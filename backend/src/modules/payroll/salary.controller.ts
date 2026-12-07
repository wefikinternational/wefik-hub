import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  ForbiddenException,
  BadRequestException,
  Req,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { SalaryService } from "./salary.service";
import {
  CreateSalaryComponentMasterDto,
  UpdateSalaryComponentMasterDto,
} from "./dto/salary-component-master.dto";
import {
  CreateSalaryTemplateV2Dto,
  CreateTemplateVersionDto,
} from "./dto/salary-template-v2.dto";
import {
  CreateSalaryRevisionV2Dto,
  AssignSalaryTemplateDto,
  BulkAssignSalaryTemplateDto,
  CalculateSalaryPreviewDto,
} from "./dto/salary-revision-v2.dto";
import { RunPayrollV2Dto } from "./dto/run-payroll-v2.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { ApiScopeGuard } from "../../common/guards/api-scope.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { OrgId } from "../../common/decorators/org-context.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import {
  RequirePermissions,
  RequireAnyPermission,
} from "../../common/decorators/permissions.decorator";
import { Role } from "@prisma/client";
import {
  AuditInterceptor,
  Audit,
  AuditMeta,
} from "../../common/interceptors/audit.interceptor";

/** Real payroll runs are audited; estimates (Calculate button) are not. */
const RUN_AUDIT: AuditMeta = {
  action: "RUN_PAYROLL",
  entity: "PayrollRun",
  getEntityId: (r, req) => r?.payrollRunId ?? r?.runId ?? r?.id ?? `${req.body?.month}-${req.body?.year}`,
  getLabel: (_r, req) => `Payroll ${req.body?.month}/${req.body?.year}`,
  skip: (_r, req) => !!req.body?.estimateOnly,
};

@ApiTags("Salary & Compensation Engine")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller("salary")
export class SalaryController {
  constructor(private readonly salaryService: SalaryService) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException("No organization context");
  }

  // ── 1. Salary Component Master ──────────────────────────────────────────

  @Get("components")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @ApiOperation({ summary: "List all master salary components for org" })
  getComponents(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.getComponents(orgId);
  }

  @Post("components")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "CREATE", entity: "SalaryComponent" })
  @ApiOperation({ summary: "Create custom master salary component" })
  createComponent(
    @OrgId() orgId: string,
    @Body() dto: CreateSalaryComponentMasterDto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.createComponent(orgId, dto);
  }

  @Put("components/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "SalaryComponent" })
  @ApiOperation({ summary: "Update master salary component" })
  updateComponent(
    @OrgId() orgId: string,
    @Param("id") id: string,
    @Body() dto: UpdateSalaryComponentMasterDto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.updateComponent(orgId, id, dto);
  }

  @Delete("components/clear-all/items")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "DELETE", entity: "SalaryComponent", getEntityId: () => "all", getLabel: () => "All salary components cleared" })
  @ApiOperation({ summary: "Clear all master salary components" })
  clearAllComponents(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.clearAllComponents(orgId);
  }

  @Post("components/reset-defaults/items")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "SalaryComponent", getEntityId: () => "all", getLabel: () => "Component library reset to defaults" })
  @ApiOperation({ summary: "Reset library to standard default components" })
  resetDefaultComponents(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.resetDefaultComponents(orgId);
  }

  @Delete("components/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "DELETE", entity: "SalaryComponent" })
  @ApiOperation({ summary: "Delete master salary component" })
  deleteComponent(@OrgId() orgId: string, @Param("id") id: string) {
    this.requireOrg(orgId);
    return this.salaryService.deleteComponent(orgId, id);
  }

  // ── 2. Salary Templates V2 ────────────────────────────────────────────────

  @Get("templates")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @ApiOperation({ summary: "List salary templates with active versions" })
  getTemplates(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.getTemplates(orgId);
  }

  @Get("templates/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequireAnyPermission("payroll:view", "payroll:run", "payroll:settings")
  @ApiOperation({ summary: "Get single template details with version history" })
  getTemplateById(@OrgId() orgId: string, @Param("id") id: string) {
    this.requireOrg(orgId);
    return this.salaryService.getTemplateById(orgId, id);
  }

  @Post("templates")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "CREATE", entity: "SalaryTemplate" })
  @ApiOperation({
    summary: "Create salary template with initial version items",
  })
  createTemplateV2(
    @OrgId() orgId: string,
    @Body() dto: CreateSalaryTemplateV2Dto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.createTemplateV2(orgId, dto);
  }

  @Post("templates/seed-defaults")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "CREATE", entity: "SalaryTemplate", getEntityId: () => "defaults", getLabel: () => "Standard templates created" })
  @ApiOperation({
    summary:
      "Create the standard Full Time (No PF / With PF), Contractual and Internship templates",
  })
  seedDefaultTemplates(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.seedDefaultTemplates(orgId);
  }

  @Post("templates/:id/versions")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "SalaryTemplate", getEntityId: (_r, req) => req.params.id, getLabel: () => "New template version" })
  @ApiOperation({ summary: "Publish new version for salary template" })
  createTemplateVersion(
    @OrgId() orgId: string,
    @Param("id") templateId: string,
    @Body() dto: CreateTemplateVersionDto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.createTemplateVersion(orgId, templateId, dto);
  }

  // ── Statutory rules (PF / ESI / PT) ──────────────────────────────────────

  @Get("statutory-config")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequireAnyPermission("payroll:settings", "payroll:run", "payroll:view")
  @ApiOperation({ summary: "PF / ESI / PT rules in force for this organisation (defaults + saved changes)" })
  getStatutoryConfig(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.getStatutorySettings(orgId);
  }

  @Put("statutory-config")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "StatutoryConfig", getEntityId: (_r, req) => req.user?.orgId, getLabel: () => "PF / ESI / PT rules changed" })
  @ApiOperation({ summary: "Save the organisation's PF / ESI / PT rules (whole config)" })
  saveStatutoryConfig(@OrgId() orgId: string, @Body() body: any) {
    this.requireOrg(orgId);
    return this.salaryService.saveStatutorySettings(orgId, body);
  }

  @Delete("statutory-config")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:settings")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "StatutoryConfig", getEntityId: (_r, req) => req.user?.orgId, getLabel: () => "PF / ESI / PT rules reset to defaults" })
  @ApiOperation({ summary: "Reset PF / ESI / PT rules to the built-in defaults" })
  resetStatutoryConfig(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.salaryService.resetStatutorySettings(orgId);
  }

  // ── 3. Employee Salary & Versioned Revisions ──────────────────────────────

  @Get("employees/:employeeId")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  @ApiOperation({
    summary: "Get employee salary assignment & revision history",
  })
  getEmployeeSalary(
    @OrgId() orgId: string,
    @Param("employeeId") employeeId: string,
    @CurrentUser() user: any,
    @Req() req: any,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.getEmployeeSalary(orgId, employeeId, {
      id: user.id,
      role: user.role,
      permissions: req.userPermissions,
    });
  }

  @Post("employees/:employeeId/assign-template")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "SalaryStructure", getEntityId: (_r, req) => req.params.employeeId, getLabel: () => "Salary template assigned" })
  @ApiOperation({
    summary: "Assign salary template to employee and generate revision",
  })
  assignTemplateToEmployee(
    @OrgId() orgId: string,
    @Param("employeeId") employeeId: string,
    @Body() dto: AssignSalaryTemplateDto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.assignTemplateToEmployee(orgId, employeeId, dto);
  }

  @Post("bulk-assign-template")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @UseInterceptors(AuditInterceptor)
  @Audit({
    action: "UPDATE",
    entity: "SalaryStructure",
    getEntityId: (_r, req) => req.body?.templateId,
    getLabel: (r) => `Salary template assigned to ${r?.saved ?? 0} employees`,
    skip: (r, req) => !!req.body?.dryRun || !r?.saved,
  })
  @ApiOperation({
    summary: "Assign one salary template to many employees (each with their own CTC); dryRun previews",
  })
  bulkAssignTemplate(@OrgId() orgId: string, @Body() dto: BulkAssignSalaryTemplateDto) {
    this.requireOrg(orgId);
    return this.salaryService.bulkAssignTemplate(orgId, dto);
  }

  @Post("employees/:employeeId/revisions")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "UPDATE", entity: "SalaryStructure", getEntityId: (_r, req) => req.params.employeeId, getLabel: () => "Salary revision" })
  @ApiOperation({
    summary: "Create versioned salary revision with component snapshot",
  })
  createSalaryRevision(
    @OrgId() orgId: string,
    @Param("employeeId") employeeId: string,
    @Body() dto: CreateSalaryRevisionV2Dto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.createSalaryRevision(orgId, employeeId, dto);
  }

  // ── 4. Calculation Preview Engine ────────────────────────────────────────

  @Post("calculate-preview")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @ApiOperation({ summary: "Live preview calculation of CTC breakdown" })
  calculateSalaryPreview(
    @OrgId() orgId: string,
    @Body() dto: CalculateSalaryPreviewDto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.calculateSalaryPreview(orgId, dto);
  }

  // ── 5. Run Payroll Engine V2 ──────────────────────────────────────────────

  @Post("run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @UseInterceptors(AuditInterceptor)
  @Audit(RUN_AUDIT)
  @ApiOperation({
    summary: "Run payroll calculation V2 using versioned salary revisions",
  })
  runPayrollV2(
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Body() dto: RunPayrollV2Dto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.runPayrollV2(orgId, dto, user.id);
  }

  @Post("v2/run")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:run")
  @UseInterceptors(AuditInterceptor)
  @Audit(RUN_AUDIT)
  @ApiOperation({
    summary:
      "Run payroll calculation V2 using versioned salary revisions (Alias)",
  })
  runPayrollV2Alias(
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Body() dto: RunPayrollV2Dto,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.runPayrollV2(orgId, dto, user.id);
  }

  @Get("runs")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:view")
  @ApiOperation({ summary: "Get list of payroll runs" })
  getPayrollRuns(@OrgId() orgId: string, @Query("year") year?: number) {
    this.requireOrg(orgId);
    return this.salaryService.getPayrollRuns(orgId, year);
  }

  @Get("runs/:id")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:view")
  @ApiOperation({ summary: "Get single payroll run details with records" })
  getPayrollRunById(@OrgId() orgId: string, @Param("id") id: string) {
    this.requireOrg(orgId);
    return this.salaryService.getPayrollRunById(orgId, id);
  }

  @Post("runs/:id/mark-paid")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions("payroll:mark_paid")
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: "MARK_PAID", entity: "PayrollRun", getEntityId: (_r, req) => req.params.id, getLabel: () => "Payroll run marked paid" })
  @ApiOperation({ summary: "Mark payroll run as paid" })
  markPaidPayrollRun(
    @OrgId() orgId: string,
    @Param("id") id: string,
    @CurrentUser() user: any,
  ) {
    this.requireOrg(orgId);
    return this.salaryService.markPaidPayrollRun(orgId, id, user.id);
  }
}
