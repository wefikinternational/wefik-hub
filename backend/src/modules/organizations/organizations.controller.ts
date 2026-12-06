import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, UseInterceptors, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { UpdateWorkPolicyDto } from './dto/update-work-policy.dto';
import { CreateSpecialWorkingDayDto } from './dto/special-working-day.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { AuditInterceptor, Audit } from '../../common/interceptors/audit.interceptor';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@ApiTags('Organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(private service: OrganizationsService) {}

  // ── Collection routes (no params) — MUST be before /:id ─────────────────────

  @Get('check-slug')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Check if a URL slug is available' })
  checkSlug(@Query('slug') slug: string) {
    return this.service.checkSlug(slug);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'ORG_CREATED', entity: 'Organization', getLabel: (r) => r?.name })
  create(@Body() dto: CreateOrganizationDto) {
    return this.service.create(dto);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN)
  findAll(@Query('page') page?: string, @Query('limit') limit?: string) {
    return this.service.findAll(+page||1, +limit||20);
  }

  @Get('plan-overview')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'All orgs with plan status — Super Admin' })
  getOrgsWithPlanOverview() {
    return this.service.getOrgsWithPlanOverview();
  }

  // ── /current/* routes — MUST be before /:id ──────────────────────────────────

  @Get('current')
  @RequirePermissions('settings:company')
  @ApiOperation({ summary: 'Get current org profile' })
  getMyOrg(@CurrentUser() user: any) {
    return this.service.getMyOrg(user.orgId);
  }

  @Patch('current')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('company_branding')
  @RequirePermissions('settings:company')
  @ApiOperation({ summary: 'Update current org profile' })
  updateMyOrg(@CurrentUser() user: any, @Body() data: any) {
    return this.service.updateMyOrg(user.orgId, data);
  }

  @Get('current/work-policy')
  @ApiOperation({ summary: 'Get current org work policy' })
  getWorkPolicy(@CurrentUser() user: any) {
    return this.service.getWorkPolicy(user.orgId);
  }

  @Patch('current/work-policy')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Update current org work policy' })
  updateWorkPolicy(@CurrentUser() user: any, @Body() dto: UpdateWorkPolicyDto) {
    return this.service.updateWorkPolicy(user.orgId, dto);
  }

  @Get('current/special-working-days')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get list of special working days' })
  getSpecialWorkingDays(@CurrentUser() user: any, @Query('year') year?: string) {
    return this.service.getSpecialWorkingDays(user.orgId, year ? parseInt(year, 10) : undefined);
  }

  @Post('current/special-working-days')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Create or update a special working day' })
  createSpecialWorkingDay(@CurrentUser() user: any, @Body() dto: CreateSpecialWorkingDayDto) {
    return this.service.createSpecialWorkingDay(user.orgId, dto, user.userId);
  }

  @Delete('current/special-working-days/:id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Delete a special working day' })
  deleteSpecialWorkingDay(@CurrentUser() user: any, @Param('id') id: string) {
    return this.service.deleteSpecialWorkingDay(user.orgId, id);
  }

  @Get('current/settings')
  @RequirePermissions('settings:company')
  getMyOrgSettings(@CurrentUser() user: any) {
    return this.service.getSettings(user.orgId);
  }

  @Patch('current/settings')
  @RequirePermissions('settings:company')
  updateMyOrgSettings(@CurrentUser() user: any, @Body() settings: Record<string, any>) {
    return this.service.updateSettings(user.orgId, settings);
  }

  @Get('current/plan')
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Get current org plan info' })
  getCurrentPlan(@CurrentUser() user: any) {
    return this.service.getPlanInfo(user.orgId);
  }

  @Get('current/checklist')
  @RequirePermissions('settings:company')
  @ApiOperation({ summary: 'Get onboarding checklist for current org' })
  getChecklist(@CurrentUser() user: any) {
    return this.service.getChecklist(user.orgId);
  }

  @Patch('current/checklist/:step')
  @RequirePermissions('settings:company')
  @ApiOperation({ summary: 'Mark a checklist step as complete' })
  completeStep(@CurrentUser() user: any, @Param('step') step: string) {
    return this.service.completeChecklistStep(user.orgId, step as any);
  }

  // ── /:id routes — AFTER all static routes ────────────────────────────────────

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    this.assertOwnOrg(user, id);
    return this.service.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdateOrganizationDto, @CurrentUser() user: any) {
    this.assertOwnOrg(user, id);
    // Org admins get the same field whitelist as PATCH /current; plan/limits/billing
    // only change through PATCH :id/plan (Super Admin).
    if (user?.role !== Role.SUPER_ADMIN) return this.service.updateMyOrg(id, dto);
    return this.service.update(id, dto);
  }

  @Get(':id/settings')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.HR_MANAGER)
  getSettings(@Param('id') id: string, @CurrentUser() user: any) {
    this.assertOwnOrg(user, id);
    return this.service.getSettings(id);
  }

  @Patch(':id/settings')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.HR_MANAGER)
  updateSettings(@Param('id') id: string, @Body() settings: Record<string, any>, @CurrentUser() user: any) {
    this.assertOwnOrg(user, id);
    return this.service.updateSettings(id, settings);
  }

  @Patch(':id/toggle-active')
  @Roles(Role.SUPER_ADMIN)
  toggleActive(@Param('id') id: string) {
    return this.service.toggleActive(id);
  }

  @Get(':id/plan')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Get plan info for an org' })
  getPlanInfo(@Param('id') id: string, @CurrentUser() user: any) {
    this.assertOwnOrg(user, id);
    return this.service.getPlanInfo(id);
  }

  @Patch(':id/plan')
  @Roles(Role.SUPER_ADMIN)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'PLAN_CHANGED', entity: 'Organization', getLabel: (r) => r?.name })
  @ApiOperation({ summary: 'Update plan, limits, expiry — Super Admin only' })
  updatePlan(@Param('id') id: string, @Body() dto: UpdatePlanDto) {
    return this.service.updatePlan(id, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Delete an organization — Super Admin only' })
  deleteOrg(@Param('id') id: string) {
    return this.service.deleteOrg(id);
  }

  @Post(':id/reseed')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Re-seed default data for an org — Super Admin only' })
  reseedOrg(@Param('id') id: string) {
    return this.service.reseedOrg(id);
  }

  /** Everyone except the Super Admin may only touch their own organization. */
  private assertOwnOrg(user: any, id: string) {
    if (user?.role === Role.SUPER_ADMIN) return;
    if (!user?.orgId || user.orgId !== id) throw new ForbiddenException('You can only access your own organization');
  }
}
