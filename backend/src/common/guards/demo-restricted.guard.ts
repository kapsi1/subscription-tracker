import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { RequestWithUser } from '../interfaces/request.interface';

export const DEMO_RESTRICTED = 'DEMO_RESTRICTED';

/**
 * Blocks actions that make no sense (or would reach the outside world) for a
 * temporary demo user: credentials changes, push subscriptions, test emails.
 * Must run after JwtAuthGuard so `req.user` is populated.
 */
@Injectable()
export class DemoRestrictedGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (req.user?.isDemo) {
      throw new ForbiddenException(DEMO_RESTRICTED);
    }
    return true;
  }
}
