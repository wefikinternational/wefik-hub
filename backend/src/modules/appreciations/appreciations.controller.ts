import { Controller, Get, Post, Body, Param, Delete, UseGuards } from '@nestjs/common';
import { AppreciationsService } from './appreciations.service';
import { CreateAppreciationDto } from './dto/create-appreciation.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@Controller('appreciations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AppreciationsController {
  constructor(private readonly appreciationsService: AppreciationsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.HR_MANAGER)
  create(@OrgId() orgId: string, @CurrentUser() user: any, @Body() dto: CreateAppreciationDto) {
    return this.appreciationsService.create(orgId, user.id, dto);
  }

  @Get()
  findAll(@OrgId() orgId: string) {
    return this.appreciationsService.findAll(orgId);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ORG_ADMIN, Role.HR_MANAGER)
  remove(@OrgId() orgId: string, @Param('id') id: string) {
    return this.appreciationsService.remove(orgId, id);
  }
}
