import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';

const ROLE_HIERARCHY: Record<string, number> = {
  SUPER_ADMIN: 0,
  ORG_ADMIN: 1,
  HR_MANAGER: 2,
  REPORTING_MANAGER: 3,
  EMPLOYEE: 4,
};

const PRESET_MAPPING: Record<string, string> = {
  'HR Manager': 'HR_MANAGER',
  'Reporting Manager': 'REPORTING_MANAGER',
  'Leave Administrator': 'LEAVE_ADMIN',
  'Payroll Executive': 'PAYROLL_EXECUTIVE',
  'Read Only': 'READ_ONLY',
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector, private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const { user } = context.switchToHttp().getRequest();
    if (!user) throw new ForbiddenException('Access denied - Roles');

    // SUPER_ADMIN bypasses all role checks
    if (user.role === Role.SUPER_ADMIN) return true;

    let effectiveRole = user.role;

    // Backward compatibility: If the user is an EMPLOYEE but has a Custom Role, 
    // evaluate them based on their Custom Role's equivalent System Role.
    if (user.role === Role.EMPLOYEE) {
      const customRoleAssignment = await this.prisma.userCustomRole.findUnique({
        where: { userId_orgId: { userId: user.id ?? user.sub, orgId: user.orgId } },
        include: { customRole: true }
      });
      
      if (customRoleAssignment?.customRole) {
        const presetName = PRESET_MAPPING[customRoleAssignment.customRole.name];
        if (presetName && ROLE_HIERARCHY[presetName] !== undefined) {
          effectiveRole = presetName;
        }
      }
    }

    const userLevel = ROLE_HIERARCHY[effectiveRole] ?? 99;
    const hasAccess = requiredRoles.some(r => userLevel <= (ROLE_HIERARCHY[r] ?? 99));

    if (!hasAccess) throw new ForbiddenException(
      `Role '${user.role}' does not have permission for this action`,
    );
    return true;
  }
}
