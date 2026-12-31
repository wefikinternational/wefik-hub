import { Controller, Get, UseGuards, ForbiddenException, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private service: DashboardService) { }

  @Get('org-admin')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Org Admin dashboard — payroll costs, compliance, headcount' })
  getOrgAdminDash(@CurrentUser() user: any) {
    if (!user.orgId) throw new ForbiddenException('No organization context');
    return this.service.getOrgAdminStats(user.orgId);
  }

  @Get('hr-manager')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER, Role.EMPLOYEE)
  @ApiOperation({ summary: 'HR Manager dashboard — today attendance, pending actions, operational view' })
  @ApiQuery({ name: 'reportsToId', required: false, description: 'Filter stats for a specific manager team' })
  getHRManagerDash(@CurrentUser() user: any, @Query('reportsToId') reportsToId?: string) {
    if (!user.orgId) throw new ForbiddenException('No organization context');
    return this.service.getHRManagerStats(user.orgId, reportsToId);
  }

  @Get('hr')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER, Role.EMPLOYEE)
  @ApiOperation({ summary: 'HR dashboard stats (org-scoped)' })
  getHrDashboard(@CurrentUser() user: any, @OrgId() orgId: string) {
    if (!orgId) {
      throw new ForbiddenException(
        'Super Admin has no organization. Use GET /dashboard/super-admin instead.',
      );
    }
    return this.service.getOrgStats(orgId);
  }

  @Get('super-admin')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Super admin global stats' })
  getSuperAdminDashboard() {
    return this.service.getSuperAdminStats();
  }

  @Get('employee-stats')
  @Roles(Role.EMPLOYEE, Role.HR_MANAGER, Role.ORG_ADMIN, Role.REPORTING_MANAGER)
  @ApiOperation({ summary: 'Employee dashboard stats (my stats)' })
  getEmployeeStats(@CurrentUser() user: any) {
    if (!user.orgId) throw new ForbiddenException('No organization context');
    return this.service.getEmployeeDashboardStats(user.orgId, user.employeeId);
  }
}
