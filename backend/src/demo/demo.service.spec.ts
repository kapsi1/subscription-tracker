import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_EMAIL_DOMAIN, DemoService } from './demo.service';

describe('DemoService', () => {
  let service: DemoService;
  let config: Record<string, string | undefined>;
  const prismaMock = {
    user: { create: jest.fn(), deleteMany: jest.fn() },
    paymentHistory: { createMany: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    config = {};
    prismaMock.user.create.mockImplementation(({ data }) =>
      Promise.resolve({
        id: 'demo-1',
        ...data,
        subscriptions: data.subscriptions.create.map((s: { name: string }, i: number) => ({
          id: `sub-${i}`,
          name: s.name,
        })),
      }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DemoService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: string) => config[key] ?? fallback),
          },
        },
      ],
    }).compile();

    service = module.get(DemoService);
  });

  describe('createDemoUser', () => {
    it('creates a flagged user with an undeliverable email and synthetic data', async () => {
      const user = await service.createDemoUser('pl', new Date(2026, 11, 8));

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data.isDemo).toBe(true);
      expect(data.isVerified).toBe(true);
      expect(data.passwordHash).toBeUndefined();
      expect(data.email).toMatch(new RegExp(`^demo-[0-9a-f-]+@${DEMO_EMAIL_DOMAIN}$`));
      expect(data.language).toBe('pl');
      expect(data.name).toBe('Użytkownik demo');
      expect(data.categories.create.length).toBeGreaterThan(0);
      expect(data.subscriptions.create.length).toBeGreaterThan(0);
      expect(user).not.toHaveProperty('subscriptions');
    });

    it('links payment history to the created subscriptions', async () => {
      await service.createDemoUser('en', new Date(2026, 11, 8));

      const { data } = prismaMock.paymentHistory.createMany.mock.calls[0][0];
      expect(data.length).toBeGreaterThan(10);
      expect(data.every((p: { userId: string }) => p.userId === 'demo-1')).toBe(true);
      expect(data.some((p: { subscriptionId: string | null }) => p.subscriptionId === null)).toBe(
        true,
      );
      expect(
        data.filter((p: { subscriptionId: string | null }) => p.subscriptionId?.startsWith('sub-'))
          .length,
      ).toBeGreaterThan(10);
    });

    it('falls back to English for an unsupported language', async () => {
      await service.createDemoUser('xx');

      const { data } = prismaMock.user.create.mock.calls[0][0];
      expect(data.language).toBe('en');
      expect(data.name).toBe('Demo User');
    });
  });

  describe('cleanupExpiredDemoUsers', () => {
    it('deletes only demo users older than the TTL', async () => {
      config.DEMO_TTL_HOURS = '6';
      prismaMock.user.deleteMany.mockResolvedValue({ count: 3 });
      const now = new Date('2026-12-08T12:00:00Z');

      const count = await service.cleanupExpiredDemoUsers(now);

      expect(count).toBe(3);
      expect(prismaMock.user.deleteMany).toHaveBeenCalledWith({
        where: { isDemo: true, createdAt: { lt: new Date('2026-12-08T06:00:00Z') } },
      });
    });

    it('uses a 24h TTL when the config value is missing or invalid', () => {
      expect(service.getTtlHours()).toBe(24);
      config.DEMO_TTL_HOURS = 'abc';
      expect(service.getTtlHours()).toBe(24);
    });
  });

  it('is enabled unless DEMO_ENABLED is "false"', () => {
    expect(service.isEnabled()).toBe(true);
    config.DEMO_ENABLED = 'false';
    expect(service.isEnabled()).toBe(false);
  });
});
