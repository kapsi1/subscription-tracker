import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { DEMO_RESTRICTED, DemoRestrictedGuard } from './demo-restricted.guard';

function contextFor(user: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('DemoRestrictedGuard', () => {
  const guard = new DemoRestrictedGuard();

  it('allows regular users', () => {
    expect(guard.canActivate(contextFor({ userId: 'u1', email: 'a@b.c', isDemo: false }))).toBe(
      true,
    );
  });

  it('rejects demo users with a recognizable error', () => {
    expect(() => guard.canActivate(contextFor({ userId: 'd1', isDemo: true }))).toThrow(
      new ForbiddenException(DEMO_RESTRICTED),
    );
  });
});
