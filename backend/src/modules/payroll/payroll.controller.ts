import { isHrSide } from '../../common/tenant/tenant.util';
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { PayrollService } from "./payroll.service";
import { SalaryService } from "./salary.service";
import { CreateSalaryStructureDto } from "./dto/salary-structure.dto";
import { CreateSalaryTemplateDto } from "./dto/salary-template.dto";
import { UpdatePfSettingsDto } from "./dto/pf-settings.dto";
import { UpdateLateDeductionPolicyDto } from "./dto/late-deduction.dto";
import { UpdateMinHoursPolicyDto } from "./dto/min-hours.dto";
import { UpdateStrictAttendancePolicyDto } from "./dto/strict-attendance.dto";
import { UpdateUnapprovedLeavePolicyDto } from "./dto/unapproved-leave-policy.dto";
import { RunPayrollDto } from "./dto/run-payroll.dto";
import { RunPayrollV2Dto } from "./dto/run-payroll-v2.dto";
import {
  PlanFeatureGuard,
  RequiresFeature,
} from "../../common/guards/plan.guard";
import {
  AuditInterceptor,
  Audit,
} from "../../common/interceptors/audit.interceptor";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import {
  ApiScopeGuard,
  RequiresScope,
} from "../../common/guards/api-scope.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions, RequireAnyPermission } from "../../common/decorators/permissions.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { OrgId } from "../../common/decorators/org-context.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Role } from "@prisma/client";

@ApiTags("Payroll")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller("payroll")
export class PayrollController {
  constructor(
    private service: PayrollService,
    private readonly salaryService: SalaryService,
  ) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException("No organization context");
  }

  // ── Salary Templates ────────────────────────────────────────────────────────

  @Get("templates")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature("salary_templates")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getTemplates(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getTemplates(orgId);
  }

  @Post("templates")
  @RequirePermissions("payroll:settings")
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature("salary_templates")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  createTemplate(@OrgId() orgId: string, @Body() dto: CreateSalaryTemplateDto) {
    this.requireOrg(orgId);
    return this.service.createTemplate(orgId, dto);
  }

  @Patch("templates/:id")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  updateTemplate(
    @Param("id") id: string,
    @OrgId() orgId: string,
    @Body() dto: Partial<CreateSalaryTemplateDto>,
  ) {
    this.requireOrg(orgId);
    return this.service.updateTemplate(id, orgId, dto);
  }

  @Delete("templates/:id")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  deleteTemplate(@Param("id") id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.deleteTemplate(id, orgId);
  }

  @Post("templates/preview-ctc")
  @RequireAnyPermission("payroll:settings", "payroll:run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({
    summary: "Preview component breakdown for a given CTC + template",
  })
  previewCtc(
    @OrgId() orgId: string,
    @Body()
    body: {
      ctcAnnual: number;
      templateId: string;
      pfOptIn?: boolean;
      vpfAmount?: number;
      esiOptIn?: boolean;
    },
  ) {
    this.requireOrg(orgId);
    return this.service.previewCtc(
      body.ctcAnnual,
      body.templateId,
      orgId,
      body.pfOptIn ?? true,
      body.vpfAmount ?? 0,
      body.esiOptIn ?? true,
    );
  }

  // ── PF Settings ─────────────────────────────────────────────────────────────

  @Get("pf-settings")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Get PF settings for all employees" })
  getBulkPfSettings(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getBulkPfSettings(orgId);
  }

  @Get("pf-settings/:employeeId")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  async getPfSettings(@Param("employeeId") employeeId: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.getPfSettings(employeeId);
  }

  @Patch("pf-settings/:employeeId")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  async updatePfSettings(
    @Param("employeeId") employeeId: string,
    @OrgId() orgId: string,
    @Body() dto: UpdatePfSettingsDto,
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.updatePfSettings(employeeId, orgId, dto);
  }

  // ── Late Deduction Policy ──────────────────────────────────────────────────

  @Get("late-deduction-policy")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Get late deduction policy" })
  getLateDeductionPolicy(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getLateDeductionPolicy(orgId);
  }

  @Patch("late-deduction-policy")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Create or update late deduction policy" })
  upsertLateDeductionPolicy(
    @OrgId() orgId: string,
    @Body() dto: UpdateLateDeductionPolicyDto,
  ) {
    this.requireOrg(orgId);
    return this.service.upsertLateDeductionPolicy(orgId, dto);
  }

  @Get("late-deduction-preview/:employeeId")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Preview late deduction for an employee" })
  async previewLateDeduction(
    @OrgId() orgId: string,
    @Param("employeeId") employeeId: string,
    @Query("month") month: string,
    @Query("year") year: string,
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    const now = new Date();
    const m = month ? +month : now.getMonth() + 1;
    const y = year ? +year : now.getFullYear();
    const from = new Date(y, m - 1, 1);
    const to = new Date(y, m, 0);
    const [policy, structure, lateCount] = await Promise.all([
      this.service.getLateDeductionPolicy(orgId),
      this.service.getSalaryStructure(employeeId),
      this.service["prisma"].attendance.count({
        where: { employeeId, date: { gte: from, lte: to }, lateMark: true },
      }),
    ]);
    const basic = structure?.basic ?? 0;
    const deductible = Math.max(0, lateCount - (policy?.graceLateCount ?? 3));
    const amount = this.service.calcLateDeduction(lateCount, basic, policy);
    return {
      lateCount,
      graceLateCount: policy?.graceLateCount ?? 3,
      deductible,
      amount,
      basic,
      policy,
    };
  }

  // ── Min Hours Policy ───────────────────────────────────────────────────────

  @Get("min-hours-policy")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature("advanced_payroll")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getMinHoursPolicy(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getMinHoursPolicy(orgId);
  }

  @Patch("min-hours-policy")
  @RequirePermissions("payroll:settings")
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature("advanced_payroll")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  upsertMinHoursPolicy(
    @OrgId() orgId: string,
    @Body() dto: UpdateMinHoursPolicyDto,
  ) {
    this.requireOrg(orgId);
    return this.service.upsertMinHoursPolicy(orgId, dto);
  }

  // ── Strict Attendance Policy ────────────────────────────────────────────────

  @Get("strict-attendance-policy")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getStrictAttendancePolicy(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getStrictAttendancePolicy(orgId);
  }

  @Patch("policies/strict-attendance")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "StrictAttendancePolicy" })
  upsertStrictAttendancePolicy(
    @OrgId() orgId: string,
    @Body() dto: UpdateStrictAttendancePolicyDto,
  ) {
    return this.service.upsertStrictAttendancePolicy(orgId, dto);
  }

  @Get("policies/unapproved-leave")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.HR_MANAGER)
  getUnapprovedLeavePolicy(@OrgId() orgId: string) {
    return this.service.getUnapprovedLeavePolicy(orgId);
  }

  @Patch("policies/unapproved-leave")
  @RequirePermissions("payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "UnapprovedLeavePolicy" })
  upsertUnapprovedLeavePolicy(
    @OrgId() orgId: string,
    @Body() dto: UpdateUnapprovedLeavePolicyDto,
  ) {
    return this.service.upsertUnapprovedLeavePolicy(orgId, dto);
  }

  // ── Salary Structures ───────────────────────────────────────────────────────

  @Get("salaries")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getSalaryList(
    @OrgId() orgId: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    this.requireOrg(orgId);
    return this.service.getOrgSalaryList(orgId, +(page || 1), +(limit || 1000));
  }

  @Get("salaries/:employeeId")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  async getSalaryStructure(@Param("employeeId") employeeId: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.getSalaryStructure(employeeId);
  }

  @Get("salaries/:employeeId/revisions")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: "Get salary revision history for an employee" })
  async getSalaryRevisions(@Param("employeeId") employeeId: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.getSalaryRevisions(employeeId);
  }

  @Post("salaries/:employeeId")
  @RequirePermissions("payroll:run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({
    action: "UPDATE",
    entity: "SalaryStructure",
    getEntityId: (r, req) => req.params.employeeId,
  })
  async setSalaryStructure(
    @Param("employeeId") employeeId: string,
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Body() dto: CreateSalaryStructureDto,
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.setSalaryStructure(employeeId, orgId, dto, user.id);
  }

  @Delete("salaries/:employeeId")
  @RequirePermissions("payroll:run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({
    action: "DELETE",
    entity: "SalaryStructure",
    getEntityId: (r, req) => req.params.employeeId,
  })
  async removeSalaryStructure(
    @Param("employeeId") employeeId: string,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.removeSalaryStructure(employeeId, orgId);
  }

  // ── Payroll Run ─────────────────────────────────────────────────────────────

  @Post("run")
  @RequirePermissions("payroll:run")
  @RequiresScope("payroll:run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({
    action: "RUN_PAYROLL",
    entity: "PayrollRecord",
    getLabel: (r) => `${r?.month}/${r?.year} - ${r?.processed} employees`,
  })
  async runPayroll(
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Body() dto: RunPayrollDto,
  ) {
    this.requireOrg(orgId);
    // V1 run is retired: delegate to the V2 engine so both endpoints give identical results.
    const r: any = await this.salaryService.runPayrollV2(
      orgId,
      dto as any,
      user.id,
    );
    return {
      ...r,
      month: dto.month,
      year: dto.year,
      processed: r?.processedCount,
    };
  }

  @Post("pre-check")
  @RequirePermissions("payroll:run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  preCheckPayroll(@OrgId() orgId: string, @Body() dto: RunPayrollDto) {
    this.requireOrg(orgId);
    return this.service.preCheckPayroll(orgId, dto);
  }

  @Get("records")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @RequiresScope("payroll:read")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getRecords(
    @OrgId() orgId: string,
    @Query("month") month?: string,
    @Query("year") year?: string,
    @Query("page") page?: string,
  ) {
    this.requireOrg(orgId);
    const now = new Date();
    return this.service.getPayrollRecords(
      orgId,
      +(month || now.getMonth() + 1),
      +(year || now.getFullYear()),
      +(page || 1),
    );
  }

  @Patch("records/mark-paid")
  @RequirePermissions("payroll:mark_paid")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "MARK_PAID", entity: "PayrollRecord" })
  async markAsPaid(
    @OrgId() orgId: string,
    @Body() body: { month: number; year: number; employeeIds?: string[] },
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, body.employeeIds ?? []);
    return this.service.markAsPaid(
      orgId,
      body.month,
      body.year,
      body.employeeIds,
    );
  }

  @Patch("records/mark-unpaid")
  @RequirePermissions("payroll:mark_paid")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "MARK_UNPAID", entity: "PayrollRecord" })
  @ApiOperation({ summary: "Revert paid payroll records back to Processed" })
  async markAsUnpaid(
    @OrgId() orgId: string,
    @Body() body: { month: number; year: number; employeeIds?: string[] },
  ) {
    this.requireOrg(orgId);
    await this.service.assertEmployeesInOrg(orgId, body.employeeIds ?? []);
    return this.service.markAsUnpaid(
      orgId,
      body.month,
      body.year,
      body.employeeIds,
    );
  }

  @Get("stats")
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getStats(
    @OrgId() orgId: string,
    @Query("month") month?: string,
    @Query("year") year?: string,
  ) {
    this.requireOrg(orgId);
    return this.service.getPayrollStats(
      orgId,
      month ? +month : undefined,
      year ? +year : undefined,
    );
  }

  @RequiresScope("payroll:read")
  @Get("payslip/:employeeId/:year/:month")
  async getPayslip(
    @Param("employeeId") employeeId: string,
    @Param("year") year: string,
    @Param("month") month: string,
    @CurrentUser() user: any,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    if (!isHrSide(user) && user.employeeId !== employeeId)
      throw new ForbiddenException("You can only view your own payslips");
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.getEmployeePayslip(employeeId, +month, +year);
  }

  @Get("my/payslips")
  @RequiresScope("payroll:read")
  getMyPayslips(@CurrentUser() user: any) {
    if (!user.employeeId)
      throw new ForbiddenException("No employee profile linked");
    return this.service.getMyPayslips(user.employeeId);
  }

  @Get("employee-payslips/:employeeId")
  @RequiresScope("payroll:read")
  async getEmployeePayslipsList(
    @OrgId() orgId: string,
    @Param("employeeId") employeeId: string,
    @CurrentUser() user?: any,
  ) {
    this.requireOrg(orgId);
    if (!isHrSide(user) && user?.employeeId !== employeeId) {
      throw new ForbiddenException("You can only view your own payslips");
    }
    await this.service.assertEmployeesInOrg(orgId, [employeeId]);
    return this.service.getMyPayslips(employeeId);
  }
}
