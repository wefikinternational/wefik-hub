import {
  Injectable, CanActivate, ExecutionContext,
  ForbiddenException, SetMetadata, Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { FeatureKey, hasFeature, isWithinLimit, getPlanStatus } from '../plans/plans.config';

export const FEATURE_KEY  = 'required_feature';
export const PLAN_KEY     = 'requires_plan';

/** Guard: org must have this feature in their plan */
export const RequiresFeature = (feature: FeatureKey) => SetMetadata(FEATURE_KEY, feature);

@Injectable()
export class PlanFeatureGuard implements CanActivate {
  private readonly logger = new Logger('PlanFeatureGuard');
  constructor(private reflector: Reflector, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.get<FeatureKey>(FEATURE_KEY, ctx.getHandler());
    if (!feature) return true; // no feature requirement

    const req = ctx.switchToHttp().getRequest();
    const orgId = req.user?.orgId;
    if (!orgId) return true; // Super admin — bypass

    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true, active: true, planExpiresAt: true, trialEndsAt: true },
    });

    if (!org) throw new ForbiddenException('Organization not found');

    const planStatus = getPlanStatus(org);
    if (planStatus.status === 'suspended') throw new ForbiddenException('Your account has been suspended. Contact support.');
    if (planStatus.status === 'expired') throw new ForbiddenException('Your plan has expired. Please renew to continue.');

    if (!hasFeature(org.plan, feature)) {
      const plan = org.plan === 'STARTER' ? 'Growth or Enterprise' : 'Enterprise';
      this.logger.debug(`Plan gate: ${feature} blocked for org ${orgId} (${org.plan})`);
      throw new ForbiddenException(
        `This feature requires the ${plan} plan. Please upgrade to access it.`
      );
    }

    return true;
  }
}

/** Middleware: check employee limit before creating a new employee */
@Injectable()
export class EmployeeLimitGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    if (req.method !== 'POST') return true; // only block creation

    const orgId = req.user?.orgId;
    if (!orgId) return true;

    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { plan: true, employeeLimit: true, active: true, planExpiresAt: true, trialEndsAt: true },
    });
    if (!org) return true;

    const planStatus = getPlanStatus(org);
    if (planStatus.status === 'suspended') throw new ForbiddenException('Account suspended.');
    if (planStatus.status === 'expired')   throw new ForbiddenException('Plan expired. Please renew.');

    const currentCount = await this.prisma.employee.count({ where: { orgId } });
    const limit = org.employeeLimit ?? 25;

    if (limit > 0 && currentCount >= limit) {
      throw new ForbiddenException(
        `Employee limit reached (${currentCount}/${limit}). Upgrade your plan to add more employees.`
      );
    }

    return true;
  }
}
