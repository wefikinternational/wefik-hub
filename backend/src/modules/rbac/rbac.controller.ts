import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RbacService } from './rbac.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions, RequireAnyPermission } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { LEARNING_PERMISSIONS, ROLE_PRESETS } from '../../common/rbac/permissions.config';

@ApiTags('RBAC')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('rbac')
export class RbacController {
  constructor(private service: RbacService) {}

  @Get('my-role')
  @ApiOperation({ summary: 'Get current user effective role and permissions' })
  async getMyRole(@CurrentUser() user: any) {
    if (!user.orgId) return { systemRole: user.role, customRole: null, permissions: [] };
    const userRole = await this.service['prisma'].userCustomRole.findUnique({
      where: { userId_orgId: { userId: user.id ?? user.sub, orgId: user.orgId } },
      include: { customRole: true },
    }).catch(() => null);
    let effectiveCustomRole = userRole?.customRole ?? null;
    let permissions = (effectiveCustomRole?.permissions as string[]) ?? [];

    if (!effectiveCustomRole) {
      const roleMap: Record<string, string> = {
        'HR_MANAGER': 'HR Manager',
        'REPORTING_MANAGER': 'Reporting Manager',
      };
      
      const defaultRoleName = roleMap[user.role];
      if (defaultRoleName) {
        const defaultRole = await this.service['prisma'].customRole.findFirst({
          where: { orgId: user.orgId, name: defaultRoleName, isDefault: true },
        });
        if (defaultRole) {
          effectiveCustomRole = defaultRole;
          permissions = defaultRole.permissions as string[];
        }
      }

      if (!effectiveCustomRole && ROLE_PRESETS[user.role as keyof typeof ROLE_PRESETS]) {
        permissions = ROLE_PRESETS[user.role as keyof typeof ROLE_PRESETS] as string[];
      }
    }

    // Same rule as PermissionsGuard: a system HR Manager whose stored default role
    // predates the Learning module still gets Learning access.
    if (user.role === 'HR_MANAGER' && !userRole?.customRole && !permissions.some(p => p.startsWith('learning:'))) {
      permissions = [...permissions, ...LEARNING_PERMISSIONS];
    }

    return {
      systemRole:  user.role,
      customRole:  effectiveCustomRole,
      permissions,
    };
  }

  @Get('permissions')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequirePermissions('settings:roles')
  getPermissionModules() {
    return this.service.getPermissionModules();
  }

  @Get('roles')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequireAnyPermission('settings:roles', 'settings:users')
  getRoles(@CurrentUser() user: any) {
    return this.service.getRoles(user.orgId);
  }

  @Post('roles')
  @RequirePermissions('settings:roles')
  createRole(@CurrentUser() user: any, @Body() dto: any) {
    return this.service.createRole(user.orgId, dto);
  }

  @Patch('roles/:id')
  @RequirePermissions('settings:roles')
  updateRole(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: any) {
    return this.service.updateRole(id, user.orgId, dto);
  }

  @Delete('roles/:id')
  @RequirePermissions('settings:roles')
  deleteRole(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.deleteRole(id, user.orgId);
  }

  @Get('users')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequirePermissions('settings:users')
  getOrgUsers(@CurrentUser() user: any) {
    return this.service.getOrgUsers(user.orgId);
  }

  @Patch('users/:userId/role')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequirePermissions('settings:users')
  assignRole(
    @Param('userId') userId: string,
    @CurrentUser() user: any,
    @Body() dto: { customRoleId: string | null },
  ) {
    return this.service.assignRole(userId, user.orgId, dto.customRoleId, user.id ?? user.sub, user);
  }

  @Patch('users/:userId/system-role')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequirePermissions('settings:users')
  updateSystemRole(
    @Param('userId') userId: string,
    @CurrentUser() user: any,
    @Body() dto: { role: Role },
  ) {
    return this.service.updateSystemRole(userId, user.orgId, dto?.role, user);
  }

  @Post('seed-defaults')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('rbac')
  @RequirePermissions('settings:roles')
  seedDefaults(@CurrentUser() user: any) {
    return this.service.seedDefaultRoles(user.orgId);
  }
}
