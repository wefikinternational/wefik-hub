import { Injectable, NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Permission, ROLE_PRESETS, ALL_PERMISSIONS } from '../../common/rbac/permissions.config';
import { Role } from '@prisma/client';

@Injectable()
export class RbacService {
  constructor(private prisma: PrismaService) { }

  // ── Custom Roles ──────────────────────────────────────────────────────────

  async getRoles(orgId: string) {
    const roles = await this.prisma.customRole.findMany({
      where: { orgId },
      include: { _count: { select: { userRoles: true } } },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return roles.map(r => ({
      ...r,
      permissions: r.permissions as string[],
      userCount: r._count.userRoles,
    }));
  }

  async createRole(orgId: string, dto: { name: string; description?: string; permissions: Permission[]; preset?: string }) {
    const existing = await this.prisma.customRole.findUnique({ where: { orgId_name: { orgId, name: dto.name } } });
    if (existing) throw new ConflictException(`Role "${dto.name}" already exists`);

    const permissions = dto.preset ? ROLE_PRESETS[dto.preset] ?? dto.permissions : dto.permissions;

    return this.prisma.customRole.create({
      data: { orgId, name: dto.name, description: dto.description, permissions: permissions as any },
    });
  }

  async updateRole(id: string, orgId: string, dto: { name?: string; description?: string; permissions?: Permission[] }) {
    const role = await this.prisma.customRole.findFirst({ where: { id, orgId } });
    if (!role) throw new NotFoundException('Role not found');
    return this.prisma.customRole.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        permissions: dto.permissions as any,
      },
    });
  }

  async deleteRole(id: string, orgId: string) {
    const role = await this.prisma.customRole.findFirst({ where: { id, orgId } });
    if (!role) throw new NotFoundException('Role not found');
    if (role.isDefault) throw new ForbiddenException('Cannot delete a default role');
    await this.prisma.customRole.delete({ where: { id } });
    return { message: `Role "${role.name}" deleted` };
  }

  // ── User Role Assignment ──────────────────────────────────────────────────

  async getOrgUsers(orgId: string) {
    const users = await this.prisma.user.findMany({
      where: { orgId },
      select: {
        id: true, email: true, role: true, active: true, lastLoginAt: true,
        employee: { select: { firstName: true, lastName: true, profilePhoto: true, department: { select: { name: true } } } },
        customRoles: {
          include: { customRole: { select: { id: true, name: true } } },
        },
      },
      orderBy: { role: 'asc' },
    });

    return users.map(u => ({
      id: u.id, email: u.email, role: u.role, active: u.active,
      lastLoginAt: u.lastLoginAt,
      name: u.employee ? `${u.employee.firstName} ${u.employee.lastName}` : u.email,
      profilePhoto: u.employee?.profilePhoto,
      department: u.employee?.department?.name,
      customRole: u.customRoles[0]?.customRole ?? null,
    }));
  }

  async assignRole(userId: string, orgId: string, customRoleId: string | null, assignedBy: string, actor?: any) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, orgId } });
    if (!user) throw new NotFoundException('User not found in this org');
    this.assertCanManage(actor, user);

    if (!customRoleId) {
      // Remove custom role assignment
      await this.prisma.userCustomRole.deleteMany({ where: { userId, orgId } });
      return { message: 'Custom role removed — user falls back to system role' };
    }

    const role = await this.prisma.customRole.findFirst({ where: { id: customRoleId, orgId } });
    if (!role) throw new NotFoundException('Role not found');

    return this.prisma.userCustomRole.upsert({
      where: { userId_orgId: { userId, orgId } },
      update: { customRoleId, assignedBy },
      create: { userId, orgId, customRoleId, assignedBy },
    });
  }

  async updateSystemRole(userId: string, orgId: string, role: Role, actor?: any) {
    // SUPER_ADMIN is never assignable from an org; anything else must be a real role.
    const ASSIGNABLE: Role[] = [Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER, Role.EMPLOYEE];
    if (!ASSIGNABLE.includes(role)) throw new BadRequestException('Invalid role');

    const user = await this.prisma.user.findFirst({ 
      where: { id: userId, orgId },
      include: { employee: { include: { designation: true } } }
    });
    if (!user) throw new NotFoundException('User not found in this org');
    this.assertCanManage(actor, user);
    // Only an Org Admin can hand out admin-level or HR-level access.
    if ((role === Role.ORG_ADMIN || role === Role.HR_MANAGER) && !this.isAdmin(actor)) {
      throw new ForbiddenException('Only an Org Admin can grant the Org Admin or HR Manager role');
    }
    // Never leave an organization without an admin.
    if (user.role === Role.ORG_ADMIN && role !== Role.ORG_ADMIN) {
      const admins = await this.prisma.user.count({ where: { orgId, role: Role.ORG_ADMIN, active: true } });
      if (admins <= 1) throw new BadRequestException('This is the only Org Admin; make someone else Org Admin first');
    }

    if (role === 'REPORTING_MANAGER') {
      if (!user.employee?.designation?.isPeopleManager) {
        throw new BadRequestException('Cannot assign REPORTING_MANAGER role to an employee whose designation is not a people manager track.');
      }
    }

    await this.prisma.userCustomRole.deleteMany({ where: { userId, orgId } });

    return this.prisma.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, email: true, role: true }
    });
  }

  async seedDefaultRoles(orgId: string) {
    const defaults = [
      { name: 'HR Manager', preset: 'HR_MANAGER', description: 'Full HR access — attendance, leaves, payroll' },
      { name: 'Payroll Executive', preset: 'PAYROLL_EXECUTIVE', description: 'Payroll run and reports only' },
      { name: 'Leave Administrator', preset: 'LEAVE_ADMIN', description: 'Manage and approve leaves' },
      { name: 'Reporting Manager', preset: 'REPORTING_MANAGER', description: 'View and approve team leaves and reports' },
      { name: 'Read Only', preset: 'READ_ONLY', description: 'View access only — no edits' },
      { name: 'Trainer', preset: 'TRAINER', description: 'Build courses, grade proofs and view learning progress' },
    ];

    for (const d of defaults) {
      const exists = await this.prisma.customRole.findUnique({ where: { orgId_name: { orgId, name: d.name } } });
      if (!exists) {
        await this.prisma.customRole.create({
          data: {
            orgId, name: d.name, description: d.description,
            isDefault: true,
            permissions: ROLE_PRESETS[d.preset] as any,
          },
        });
      }
    }
  }

  getPermissionModules() {
    return { modules: require('../../common/rbac/permissions.config').PERMISSION_MODULES, presets: Object.keys(ROLE_PRESETS) };
  }

  private isAdmin(actor: any) {
    return actor?.role === Role.ORG_ADMIN || actor?.role === Role.SUPER_ADMIN;
  }

  /**
   * Who may change someone's access: never yourself, never via an API key, and
   * only an Org Admin may change the access of an Org Admin or HR Manager.
   */
  private assertCanManage(actor: any, target: { id: string; role: Role }) {
    if (!actor) return; // internal callers
    if (actor.isApiKey) throw new ForbiddenException('API keys cannot change user roles');
    if ((actor.id ?? actor.sub) === target.id) throw new ForbiddenException('You cannot change your own role');
    if ((target.role === Role.ORG_ADMIN || target.role === Role.HR_MANAGER) && !this.isAdmin(actor)) {
      throw new ForbiddenException('Only an Org Admin can change the role of an Org Admin or HR Manager');
    }
  }
}
