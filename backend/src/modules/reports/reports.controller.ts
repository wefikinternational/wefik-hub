import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ApiScopeGuard, RequiresScope } from '../../common/guards/api-scope.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions, RequireAnyPermission } from '../../common/decorators/permissions.decorator';

/** Salary, PF/UAN/ESI numbers are payroll data: shown only to people with a payroll permission. */
const canSeePay = (req: any) => {
  const p: string[] = req?.userPermissions || [];
  return p.includes('ADMIN_OVERRIDE') || p.includes('payroll:view') || p.includes('payroll:reports');
};
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@UseGuards(PlanFeatureGuard)
@RequiresFeature('full_reports')
@Controller('reports')
export class ReportsController {
  constructor(private service: ReportsService) {}

  @Get('employees/headcount')
  @RequirePermissions('reports:view')
  employeeHeadcount(@OrgId() orgId: string) {
    return this.service.employeeHeadcount(orgId);
  }

  @Get('employees/list')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  employeeList(
    @Req() req: any,
    @OrgId() orgId: string,
    @Query('departmentId')  departmentId?:  string,
    @Query('designationId') designationId?: string,
    @Query('status')        status?:        string,
    @Query('search')        search?:        string,
  ) {
    return this.service.employeeList(orgId, { departmentId, designationId, status, search }, canSeePay(req));
  }

  @Get('employees/statutory')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  @RequireAnyPermission('payroll:view', 'payroll:reports')
  @ApiOperation({ summary: 'Employee statutory data export (PF/ESI/UAN)' })
  employeeStatutoryExport(@OrgId() orgId: string) {
    return this.service.employeeStatutoryExport(orgId);
  }

  @Get('attendance/summary')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  attendanceSummary(
    @OrgId() orgId: string,
    @Query('month') month?: string,
    @Query('year')  year?:  string,
  ) {
    const now = new Date();
    return this.service.attendanceSummary(orgId, +(month ?? now.getMonth()+1), +(year ?? now.getFullYear()));
  }

  @Get('attendance/trend')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  attendanceTrend(@OrgId() orgId: string, @Query('year') year?: string) {
    return this.service.attendanceTrend(orgId, +(year ?? new Date().getFullYear()));
  }

  @Get('leaves/summary')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  leaveSummary(@OrgId() orgId: string, @Query('year') year?: string) {
    return this.service.leaveSummary(orgId, +(year ?? new Date().getFullYear()));
  }

  @Get('payroll/summary')
  @RequiresScope('reports:read')
  @RequirePermissions('reports:view')
  @RequireAnyPermission('payroll:view', 'payroll:reports')
  payrollSummary(@OrgId() orgId: string, @Query('year') year?: string) {
    return this.service.payrollSummary(orgId, +(year ?? new Date().getFullYear()));
  }
}
