import { Controller, Get, Query, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@ApiTags('Audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('audit')
export class AuditController {
  constructor(private service: AuditService) {}

  @Get()
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('audit_log')
  @RequirePermissions('settings:audit_log')
  @ApiOperation({ summary: 'Get audit logs for current org' })
  getOrgLogs(
    @CurrentUser() user: any,
    @Query('page')   page?:   string,
    @Query('limit')  limit?:  string,
    @Query('action') action?: string,
    @Query('entity') entity?: string,
    @Query('userId') userId?: string,
    @Query('from')   from?:   string,
    @Query('to')     to?:     string,
  ) {
    return this.service.getOrgLogs(user.orgId, {
      page: +page||1, limit: +limit||50,
      action, entity, userId, from, to,
    });
  }

  @Get('entity/:entity/:entityId')
  @UseGuards(PlanFeatureGuard)
  @RequiresFeature('audit_log')
  @RequirePermissions('settings:audit_log')
  @ApiOperation({ summary: 'Get change history for a specific entity' })
  getEntityHistory(
    @CurrentUser() user: any,
    @Param('entity')   entity:   string,
    @Param('entityId') entityId: string,
  ) {
    return this.service.getEntityHistory(entity, entityId, user.role === 'SUPER_ADMIN' ? undefined : user.orgId ?? '__none__');
  }

  @Get('super-admin')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'All audit logs across all orgs — Super Admin' })
  getAllLogs(
    @Query('page')   page?:   string,
    @Query('limit')  limit?:  string,
    @Query('action') action?: string,
    @Query('entity') entity?: string,
    @Query('orgId')  orgId?:  string,
  ) {
    return this.service.getAllLogs({
      page: +page||1, limit: +limit||50,
      action, entity, orgId,
    });
  }
}
