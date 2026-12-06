import { Controller, Get, Put, Body, UseGuards, Param, Patch, Query, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OvertimeService } from './overtime.service';
import { UpdateOvertimePolicyDto, ProcessOvertimeRequestDto } from './dto/overtime.dto';

@Controller('overtime')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OvertimeController {
  constructor(private service: OvertimeService) {}

  @Get('policy')
  getPolicy(@OrgId() orgId: string) {
    return this.service.getPolicy(orgId);
  }

  @Put('policy')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  updatePolicy(@OrgId() orgId: string, @Body() dto: UpdateOvertimePolicyDto) {
    return this.service.updatePolicy(orgId, dto);
  }

  @Get('requests')
  getRequests(
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Query('month') month?: string,
    @Query('year') year?: string
  ) {
    const isHr = ['HR_MANAGER', 'ORG_ADMIN', 'SUPER_ADMIN'].includes(user.role);
    if (!isHr && !user.employeeId) return [];
    
    const managerId = isHr ? undefined : user.employeeId;
    return this.service.getRequests(orgId, managerId, month ? +month : undefined, year ? +year : undefined);
  }

  @Patch('requests/:id')
  processRequest(
    @OrgId() orgId: string,
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: ProcessOvertimeRequestDto
  ) {
    const isHr = ['HR_MANAGER', 'ORG_ADMIN', 'SUPER_ADMIN'].includes(user.role);
    if (!isHr && !user.employeeId) {
      throw new ForbiddenException("User has no employee profile to authorize this request");
    }

    const filterByManagerId = isHr ? undefined : user.employeeId;
    return this.service.processRequest(orgId, id, user.employeeId, filterByManagerId, dto);
  }
}
