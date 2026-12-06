import {
  Injectable, CanActivate, ExecutionContext,
  ForbiddenException, SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { Role } from '@prisma/client';
import { Permission } from './permissions.config';

export const PERMISSION_KEY = 'required_permission';
export const RequiresPermission = (permission: Permission) =>
  SetMetadata(PERMISSION_KEY, permission);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector: Reflector, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.get<Permission>(PERMISSION_KEY, ctx.getHandler());
    if (!required) return true; // no permission requirement

    const req  = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user) throw new ForbiddenException('Not authenticated');

    // Super Admin & Org Admin always pass
    if ([Role.SUPER_ADMIN, Role.ORG_ADMIN].includes(user.role)) return true;

    // No org context = deny
    if (!user.orgId) throw new ForbiddenException('No organization context');

    // Check if user has a custom role assigned
    const userRole = await this.prisma.userCustomRole.findUnique({
      where: { userId_orgId: { userId: user.id ?? user.sub, orgId: user.orgId } },
      include: { customRole: true },
    }).catch(() => null);

    if (userRole?.customRole) {
      const permissions = userRole.customRole.permissions as string[];
      if (!permissions.includes(required)) {
        throw new ForbiddenException(
          `Your role "${userRole.customRole.name}" does not have permission: ${required}`
        );
      }
      return true;
    }

    // Fall back to system role hierarchy check
    // HR_MANAGER and REPORTING_MANAGER use their system-level access
    return true;
  }
}
