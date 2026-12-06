import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ShiftsService } from './shifts.service';
import { CreateShiftDto } from './dto/create-shift.dto';
import { AssignShiftDto } from './dto/assign-shift.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('Shifts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('shifts')
export class ShiftsController {
  constructor(private service: ShiftsService) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException('Organization context required');
  }

  @Post()
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  create(@OrgId() orgId: string, @Body() dto: CreateShiftDto) {
    this.requireOrg(orgId);
    return this.service.create(orgId, dto);
  }

  @Get()
  findAll(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.findAll(orgId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.findOne(id, orgId);
  }

  @Patch(':id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  update(@Param('id') id: string, @OrgId() orgId: string, @Body() dto: Partial<CreateShiftDto>) {
    this.requireOrg(orgId);
    return this.service.update(id, orgId, dto);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  remove(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.remove(id, orgId);
  }

  @Get('roster/week')
  @ApiOperation({ summary: 'Get shift assignments for a week' })
  getWeekRoster(
    @OrgId() orgId: string,
    @Query('from') from: string,
    @Query('to') to: string,
  ) {
    this.requireOrg(orgId);
    return this.service.getWeekRoster(orgId, from, to);
  }

  @Post('assign/remove')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Remove shift assignment for an employee from a date or range' })
  async removeShiftForDate(
    @OrgId() orgId: string,
    @Body() body: { employeeId: string; date: string; toDate?: string },
  ) {
    this.requireOrg(orgId);
    await this.service.assertInOrg(orgId, [body?.employeeId]);
    return this.service.removeShiftForDate(body.employeeId, body.date, body.toDate);
  }

  @Get('assignment/:employeeId/:date')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  @ApiOperation({ summary: 'Get shift assignment for an employee on a specific date' })
  async getAssignmentForDate(
    @OrgId() orgId: string,
    @Param('employeeId') employeeId: string,
    @Param('date') date: string,
  ) {
    this.requireOrg(orgId);
    await this.service.assertInOrg(orgId, [employeeId]);
    return this.service.getShiftForDate(employeeId, new Date(date));
  }

  @Post('assign')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Assign shift to employee' })
  async assignShift(@OrgId() orgId: string, @Body() dto: AssignShiftDto) {
    this.requireOrg(orgId);
    await this.service.assertInOrg(orgId, [dto?.employeeId], [dto?.shiftId]);
    return this.service.assignShift(orgId, dto);
  }

  @Patch('employees/:employeeId')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Assign or update employee shift' })
  async updateShift(@Param('employeeId') employeeId: string, @OrgId() orgId: string, @Body() dto: AssignShiftDto) {
    this.requireOrg(orgId);
    await this.service.assertInOrg(orgId, [employeeId], [dto?.shiftId]);
    return this.service.assignShift(orgId, { ...dto, employeeId });
  }

  // @Get('roster/employees')
  // @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  // @ApiOperation({ summary: 'Get employee shift roster' })
  // getShifts(@OrgId() orgId: string, @Query('q') q?: string, @Query('departmentId') depId?: string) {
  //   this.requireOrg(orgId);
  //   return this.service.getRoster(orgId, q, depId);
  // }

  // @Post('roster/auto-assign')
  // @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  // @ApiOperation({ summary: 'Auto assign unassigned employees to default shift' })
  // autoAssign(@OrgId() orgId: string) {
  //   this.requireOrg(orgId);
  //   return this.service.autoAssign(orgId);
  // }

  @Post('assign-bulk')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Assign shift to multiple employees in bulk' })
  async assignShiftBulk(
    @OrgId() orgId: string,
    @Body() dto: { employeeIds: string[]; shiftId: string; effectiveFrom: string; effectiveTo?: string }
  ) {
    this.requireOrg(orgId);
    await this.service.assertInOrg(orgId, dto?.employeeIds ?? [], [dto?.shiftId]);
    return this.service.assignShiftBulk(orgId, dto);
  }
}
