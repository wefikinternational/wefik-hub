import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ApiScopeGuard, RequiresScope } from '../../common/guards/api-scope.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('Departments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, ApiScopeGuard)
@Controller('departments')
export class DepartmentsController {
  constructor(private service: DepartmentsService) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException('Super Admin must select an organization first');
  }

  @Post()
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  create(@OrgId() orgId: string, @Body() dto: CreateDepartmentDto) {
    this.requireOrg(orgId);
    return this.service.create(orgId, dto);
  }

  @Get()
  @RequiresScope('departments:read')
  findAll(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.findAll(orgId);
  }

  @Get(':id')
  @RequiresScope('departments:read')
  findOne(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.findOne(id, orgId);
  }

  @Patch(':id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  update(@Param('id') id: string, @OrgId() orgId: string, @Body() dto: UpdateDepartmentDto) {
    this.requireOrg(orgId);
    return this.service.update(id, orgId, dto);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  remove(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.remove(id, orgId);
  }
}
