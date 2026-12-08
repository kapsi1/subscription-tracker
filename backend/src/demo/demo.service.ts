import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AlertType, ReminderUnit, type User } from '@prisma/client';
import { LOCALES } from '@subtracker/shared';
import { PrismaService } from '../prisma/prisma.service';
import { buildDemoData, DEMO_CURRENCY, DEMO_MONTHLY_BUDGET } from './demo-data';

export const DEMO_EMAIL_DOMAIN = 'demo.invalid';
const DEFAULT_TTL_HOURS = 24;

@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  isEnabled(): boolean {
    return this.configService.get<string>('DEMO_ENABLED', 'true') !== 'false';
  }

  /** How long a demo user (and its access token) lives. */
  getTtlHours(): number {
    const raw = Number(this.configService.get<string | number>('DEMO_TTL_HOURS'));
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_HOURS;
  }

  async createDemoUser(language: string, now: Date = new Date()): Promise<User> {
    const lang = language in LOCALES ? language : 'en';
    const data = buildDemoData(now, lang);
    const locale = (LOCALES as Record<string, { demo?: { userName?: string } }>)[lang];

    const user = await this.prisma.user.create({
      data: {
        // `.invalid` is a reserved TLD: nothing can ever be delivered there.
        email: `demo-${randomUUID()}@${DEMO_EMAIL_DOMAIN}`,
        name: locale?.demo?.userName ?? 'Demo User',
        isDemo: true,
        isVerified: true,
        language: lang,
        currency: DEMO_CURRENCY,
        monthlyBudget: DEMO_MONTHLY_BUDGET,
        defaultReminders: {
          create: [{ type: AlertType.email, value: 3, unit: ReminderUnit.days }],
        },
        categories: { create: data.categories },
        subscriptions: {
          create: data.subscriptions.map(({ alerts, paymentDates: _, ...sub }) => ({
            ...sub,
            alerts: { create: alerts },
          })),
        },
      },
      include: { subscriptions: { select: { id: true, name: true } } },
    });

    const idByName = new Map(user.subscriptions.map((s) => [s.name, s.id]));

    await this.prisma.paymentHistory.createMany({
      data: [
        ...data.subscriptions.flatMap((sub) =>
          sub.paymentDates.map((paidAt) => ({
            userId: user.id,
            subscriptionId: idByName.get(sub.name) ?? null,
            subscriptionName: sub.name,
            amount: sub.amount,
            currency: sub.currency,
            paidAt,
          })),
        ),
        ...data.standalonePayments.map((payment) => ({
          userId: user.id,
          subscriptionId: null,
          currency: DEMO_CURRENCY,
          ...payment,
        })),
      ],
    });

    this.logger.log({ msg: 'Demo user created', event: 'demo_user_created', userId: user.id });
    const { subscriptions: _subs, ...userWithoutRelations } = user;
    return userWithoutRelations;
  }

  /** Removes expired demo users; all their data goes with them via ON DELETE CASCADE. */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanupExpiredDemoUsers(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.getTtlHours() * 60 * 60 * 1000);
    const { count } = await this.prisma.user.deleteMany({
      where: { isDemo: true, createdAt: { lt: cutoff } },
    });

    if (count > 0) {
      this.logger.log({ msg: 'Expired demo users removed', event: 'demo_cleanup', count });
    }
    return count;
  }
}
