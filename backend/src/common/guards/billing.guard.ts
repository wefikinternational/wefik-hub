import {
  Injectable, CanActivate, ExecutionContext, ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { getPlanStatus } from '../plans/plans.config';

/**
 * BillingGuard — applied globally, after JwtAuthGuard (see app.module).
 * Read (GET) requests always pass through.
 * Write (POST/PATCH/PUT/DELETE) requests are blocked when org is hard-locked
 * (expired past grace period, or suspended).
 */
@Injectable()
export class BillingGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();

    // Only block writes; sign-in/out and password changes always work.
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
    if (String(req.originalUrl || req.url || '').includes('/auth/')) return true;

    // Super Admin and unauthenticated (login) bypass
    const user = req.user;
    if (!user || !user.orgId) return true;

    const org = await this.prisma.organization.findUnique({
      where: { id: user.orgId },
      select: { plan: true, planExpiresAt: true, trialEndsAt: true, active: true },
    }).catch(() => null);

    if (!org) return true;

    const planStatus = getPlanStatus(org);

    if (planStatus.status === 'suspended') {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact support.'
      );
    }

    if (planStatus.isHardLocked) {
      throw new ForbiddenException(
        'Your plan has expired. Please renew to continue making changes.'
      );
    }

    return true;
  }
}
