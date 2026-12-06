import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiKeysService } from './api-keys.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PlanFeatureGuard, RequiresFeature } from '../../common/guards/plan.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('API Keys')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PlanFeatureGuard)
@RequiresFeature('api_access')
@Roles(Role.ORG_ADMIN)
@Controller('api-keys')
export class ApiKeysController {
  constructor(private service: ApiKeysService) {}

  @Get('scopes')
  getScopes() {
    return this.service.getScopes();
  }

  @Get()
  @ApiOperation({ summary: 'List API keys for org' })
  listKeys(@OrgId() orgId: string) {
    return this.service.listKeys(orgId);
  }

  @Post()
  @ApiOperation({ summary: 'Create new API key — returns raw key once only' })
  createKey(@OrgId() orgId: string, @CurrentUser() user: any, @Body() dto: any) {
    return this.service.createKey(orgId, user.id ?? user.sub, dto);
  }

  @Patch(':id/revoke')
  @ApiOperation({ summary: 'Revoke (disable) an API key' })
  revokeKey(@Param('id') id: string, @OrgId() orgId: string) {
    return this.service.revokeKey(id, orgId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Permanently delete an API key' })
  deleteKey(@Param('id') id: string, @OrgId() orgId: string) {
    return this.service.deleteKey(id, orgId);
  }
}
