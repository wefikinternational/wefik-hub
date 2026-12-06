import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CustomFieldsService, Resource } from './custom-fields.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('Custom Fields')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('custom-fields')
export class CustomFieldsController {
  constructor(private service: CustomFieldsService) {}

  // ── Field Definitions ─────────────────────────────────────────────────────

  @Get()
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('custom_fields')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  getFields(@OrgId() orgId: string, @Query('resource') resource?: Resource) {
    return this.service.getFields(orgId, resource);
  }

  @Post()
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('custom_fields')
  @Roles(Role.ORG_ADMIN)
  @ApiOperation({ summary: 'Create a custom field' })
  createField(@OrgId() orgId: string, @Body() dto: any) {
    return this.service.createField(orgId, dto);
  }

  @Patch(':id')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('custom_fields')
  @Roles(Role.ORG_ADMIN)
  updateField(@OrgId() orgId: string, @Param('id') id: string, @Body() dto: any) {
    return this.service.updateField(id, orgId, dto);
  }

  @Delete(':id')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('custom_fields')
  @Roles(Role.ORG_ADMIN)
  deleteField(@OrgId() orgId: string, @Param('id') id: string) {
    return this.service.deleteField(id, orgId);
  }

  @Patch('reorder/:resource')
  @Roles(Role.ORG_ADMIN)
  reorder(@OrgId() orgId: string, @Param('resource') resource: Resource, @Body() body: { ids: string[] }) {
    return this.service.reorderFields(orgId, resource, body.ids);
  }

  // ── Employee Values ───────────────────────────────────────────────────────

  @Get('employee/:employeeId/values')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  getEmployeeValues(@Param('employeeId') employeeId: string, @OrgId() orgId: string, @CurrentUser() user?: any) {
    if (user && user.role === Role.EMPLOYEE && user.employeeId !== employeeId) {
      throw new ForbiddenException('You can only view your own custom fields');
    }
    return this.service.getEmployeeCustomValues(employeeId, orgId);
  }

  @Patch('employee/:employeeId/values')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  setEmployeeValues(
    @Param('employeeId') employeeId: string,
    @OrgId() orgId: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user?: any,
  ) {
    if (user && user.role === Role.EMPLOYEE && user.employeeId !== employeeId) {
      throw new ForbiddenException('You can only edit your own custom fields');
    }
    return this.service.setEmployeeCustomValues(employeeId, orgId, body);
  }
}
