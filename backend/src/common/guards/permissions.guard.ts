import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { LEARNING_PERMISSIONS, Permission, ROLE_PRESETS } from '../rbac/permissions.config';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const anyPermissions = this.reflector.getAllAndOverride<string[]>('any_permissions', [
      context.getHandler(),
      context.getClass(),
    ]);

    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (isPublic) {
      if (user) request.userPermissions = [];
      return true;
    }

    if (!user) {
      throw new ForbiddenException('Access denied - Permissions');
    }

    let userPermissions: string[] = [];

    // Admins bypass all granular permission checks
    if (user.role === Role.SUPER_ADMIN || user.role === Role.ORG_ADMIN) {
      // For admins, we just give them all permissions implicitly, but we'll attach an empty array or ALL
      request.userPermissions = ['ADMIN_OVERRIDE'];
      return true;
    }

    // Fetch user's custom role permissions
    const userCustomRole = await this.prisma.userCustomRole.findUnique({
      where: {
        userId_orgId: {
          userId: user.id ?? user.sub,
          orgId: user.orgId,
        },
      },
      include: {
        customRole: true,
      },
    });

    if (userCustomRole && userCustomRole.customRole) {
      userPermissions = userCustomRole.customRole.permissions as string[];
    } else {
      // Fallback to the DB default role for this system role
      const roleMap: Record<string, string> = {
        'HR_MANAGER': 'HR Manager',
        'REPORTING_MANAGER': 'Reporting Manager',
      };

      const defaultRoleName = roleMap[user.role];
      let dbDefaultPermissions: string[] | null = null;

      if (defaultRoleName) {
        const defaultRole = await this.prisma.customRole.findFirst({
          where: {
            orgId: user.orgId,
            name: defaultRoleName,
            isDefault: true,
          },
        });
        if (defaultRole) {
          dbDefaultPermissions = defaultRole.permissions as string[];
        }
      }

      if (dbDefaultPermissions) {
        userPermissions = dbDefaultPermissions;
        // Stored default roles predate the Learning module: a system HR Manager
        // keeps full Learning access unless the role already lists learning:* keys.
        if (user.role === 'HR_MANAGER' && !userPermissions.some(p => p.startsWith('learning:'))) {
          userPermissions = [...userPermissions, ...LEARNING_PERMISSIONS];
        }
      } else if (ROLE_PRESETS[user.role as keyof typeof ROLE_PRESETS]) {
        userPermissions = ROLE_PRESETS[user.role as keyof typeof ROLE_PRESETS] as string[];
      } else if (user.role === 'EMPLOYEE') {
        userPermissions = [];
      } else {
        throw new ForbiddenException('You do not have a custom role with required permissions');
      }
    }

    // Inject permissions into request for controllers to use
    request.userPermissions = userPermissions;

    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasAllRequired = requiredPermissions.every(permission =>
        userPermissions.includes(permission)
      );
      if (!hasAllRequired) {
        throw new ForbiddenException('You do not have permission to perform this action');
      }
    }

    if (anyPermissions && anyPermissions.length > 0) {
      const hasAnyRequired = anyPermissions.some(permission =>
        userPermissions.includes(permission)
      );
      if (!hasAnyRequired) {
        throw new ForbiddenException('You do not have any of the required permissions to perform this action');
      }
    }

    return true;
  }
}
