import { isHrSide } from '../../common/tenant/tenant.util';
import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, UseInterceptors, ForbiddenException, BadRequestException, NotFoundException, UploadedFile, UploadedFiles, Res, Req
} from '@nestjs/common';
import { Response, Request } from 'express';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AuditInterceptor, Audit } from '../../common/interceptors/audit.interceptor';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes } from '@nestjs/swagger';
import { LeavesService } from './leaves.service';
import { CreateLeavePolicyDto } from './dto/leave-policy.dto';
import { ApplyLeaveDto } from './dto/apply-leave.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ApiScopeGuard, RequiresScope } from '../../common/guards/api-scope.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions, RequireAnyPermission } from '../../common/decorators/permissions.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import { StorageService } from '../storage/storage.service';

@ApiTags('Leaves')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller('leaves')
export class LeavesController {
  constructor(private service: LeavesService, private storage: StorageService) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException('No organization context');
  }

  // ── Policies ──────────────────────────────────────────────────────────────

  @Post('policies')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  createPolicy(@OrgId() orgId: string, @Body() dto: CreateLeavePolicyDto) {
    this.requireOrg(orgId);
    return this.service.createPolicy(orgId, dto);
  }

  @Get('policies')
  getPolicies(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getPolicies(orgId);
  }

  @Patch('policies/:id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  updatePolicy(@Param('id') id: string, @OrgId() orgId: string, @Body() dto: Partial<CreateLeavePolicyDto>) {
    this.requireOrg(orgId);
    return this.service.updatePolicy(id, orgId, dto);
  }

  @Delete('policies/:id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  deletePolicy(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.deletePolicy(id, orgId);
  }

  @Post('policies/allocate')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Allocate leave balances for all employees for a year' })
  allocateBalances(@OrgId() orgId: string, @Query('year') year?: string) {
    this.requireOrg(orgId);
    return this.service.allocateBalances(orgId, +(year || new Date().getFullYear()));
  }

  @Post('policies/carry-forward')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Trigger Carry Forward process immediately for an organization for a year' })
  triggerCarryForward(@OrgId() orgId: string, @Query('year') year?: string) {
    this.requireOrg(orgId);
    return this.service.processCarryForwardForOrg(orgId, +(year || new Date().getFullYear()));
  }

  // ── Leave Requests ────────────────────────────────────────────────────────

  @Post('apply')
  @RequiresScope('leaves:write')
  @UseInterceptors(FilesInterceptor('files', 5, { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 5 } }), AuditInterceptor)
  @ApiConsumes('multipart/form-data')
  @Audit({ action: 'CREATE', entity: 'LeaveRequest', getLabel: (r) => `${r?.leaveType} - ${r?.days} day(s)` })
  @ApiOperation({ summary: 'Apply for leave' })
  async applyLeave(
    @CurrentUser() user: any, 
    @OrgId() orgId: string, 
    @Body() dto: ApplyLeaveDto,
    @UploadedFiles() files?: Express.Multer.File[]
  ) {
    this.requireOrg(orgId);
    
    const missingFields: string[] = [];

    if ((user?.isApiKey || !user?.employeeId) && !dto.email && !dto.employeeId) {
      missingFields.push('email');
    }
    if (!dto.leaveType || !String(dto.leaveType).trim()) {
      missingFields.push('leaveType');
    }
    if (!dto.fromDate || !String(dto.fromDate).trim()) {
      missingFields.push('fromDate');
    }
    if (!dto.toDate || !String(dto.toDate).trim()) {
      missingFields.push('toDate');
    }
    if (!dto.reason || !String(dto.reason).trim()) {
      missingFields.push('reason');
    }

    if (missingFields.length > 0) {
      if (missingFields.length === 1) {
        throw new BadRequestException(`${missingFields[0]} is a required field`);
      }
      throw new BadRequestException(`Missing required fields: ${missingFields.join(', ')}`);
    }

    let targetEmployeeId = user?.employeeId;

    if (dto.email && (user?.isApiKey || ['ORG_ADMIN', 'HR_MANAGER', 'LEAVE_APPROVER', 'SUPER_ADMIN'].includes(user?.role))) {
      const emp = await this.service.findEmployeeIdByEmail(orgId, dto.email);
      targetEmployeeId = emp.id;
    } else if (dto.employeeId && (user?.isApiKey || ['ORG_ADMIN', 'HR_MANAGER', 'LEAVE_APPROVER', 'SUPER_ADMIN'].includes(user?.role))) {
      targetEmployeeId = dto.employeeId;
    }

    if (!targetEmployeeId) {
      throw new BadRequestException('Target employee could not be resolved');
    }

    if (dto.leaveType === 'COMP_OFF' || dto.leaveType === 'Compensatory Leave') {
      if (!['ORG_ADMIN', 'HR_MANAGER', 'SUPER_ADMIN'].includes(user?.role) && !user?.isApiKey) {
        throw new ForbiddenException('Only HR can apply for Comp-Off leave');
      }
    }

    return this.service.applyLeave(targetEmployeeId, orgId, dto, files);
  }

  @Get('download')
  @ApiOperation({ summary: 'Download a leave attachment' })
  async downloadAttachment(
    @Query('key') key: string,
    @Res() res: Response,
    @OrgId() orgId: string,
    @CurrentUser() user: any,
  ) {
    if (!key) throw new ForbiddenException('No key provided');
    // Keys are leaves/<orgId>/<employeeId>/<random>.<ext>: same org only, and plain
    // employees only their own files (managers/HR review attachments of others).
    const own = user?.role === Role.EMPLOYEE && !user?.isApiKey;
    const prefix = own ? `leaves/${orgId}/${user.employeeId}/` : `leaves/${orgId}/`;
    if (!orgId || key.includes('..') || !key.startsWith(prefix)) throw new ForbiddenException('Access denied');
    const buffer = await this.storage.getBuffer(key);
    // basic content type detection based on extension
    const ext = key.split('.').pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      'png': 'image/png', 'jpg': 'image/jpeg', 'jpeg': 'image/jpeg', 'pdf': 'application/pdf'
    };
    res.setHeader('Content-Type', mimeTypes[ext!] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${(key.split('/').pop() || 'file').replace(/[^\w.-]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Get()
  @RequiresScope('leaves:read')
  @RequireAnyPermission('leaves:view', 'leaves:view_team')
  @ApiOperation({ summary: 'List all leave requests (HR view)' })
  getLeaveRequests(
    @OrgId() orgId: string,
    @Req() req: Request,
    @Query('status') status?: string,
    @Query('employeeId') employeeId?: string,
    @Query('reportsToId') reportsToId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.requireOrg(orgId);
    
    const user = (req as any).user;
    const permissions = (req as any).userPermissions || [];
    const canViewAll = permissions.includes('leaves:view') || permissions.includes('ADMIN_OVERRIDE');
    const canViewTeam = permissions.includes('leaves:view_team');
    
    // If they can't view all, but they passed their own employeeId, that's fine
    if (!canViewAll && user?.employeeId && employeeId === user.employeeId) {
      // Allowed to view own
    } else if (!canViewAll) {
      if (canViewTeam) {
        // Enforce team view
        reportsToId = user.employeeId;
      } else {
        throw new ForbiddenException("You do not have permission to view these leave requests");
      }
    }

    return this.service.getLeaveRequests(orgId, status, employeeId, reportsToId, +(page || 1), +(limit || 20));
  }

  @Get('my')
  @RequiresScope('leaves:read')
  @ApiOperation({ summary: 'My leave requests and balances' })
  getMyLeaves(
    @CurrentUser() user: any,
    @OrgId() orgId: string,
    @Query('year') year?: string,
    @Query('employeeId') qEmployeeId?: string,
    @Query('email') qEmail?: string,
  ) {
    this.requireOrg(orgId);
    // Looking up someone else is for HR / admins / API keys only; everyone else gets their own.
    const requested = qEmployeeId || qEmail;
    if (requested && !isHrSide(user) && requested !== user.employeeId && requested !== user.email) {
      throw new ForbiddenException('You can only view your own leaves');
    }
    const targetEmployeeId = requested || user.employeeId || user.email;
    if (!targetEmployeeId) {
      throw new BadRequestException('Target employeeId or email parameter is required when not authenticated as an employee');
    }
    return this.service.getMyLeaves(targetEmployeeId, orgId, year ? +year : undefined);
  }

  @RequiresScope('leaves:read')
  @Get('balances/:employeeId')
  getBalances(@Param('employeeId') employeeId: string, @OrgId() orgId: string, @Query('year') year?: string, @CurrentUser() user?: any) {
    this.requireOrg(orgId);
    if (user && user.role === Role.EMPLOYEE && user.employeeId !== employeeId && user.email !== employeeId && user.id !== employeeId) {
       throw new ForbiddenException('You can only view your own balances');
    }
    return this.service.getBalances(employeeId, year ? +year : undefined, orgId);
  }

  @Patch('approve')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  @ApiOperation({ summary: 'Approve a pending leave application by email and fromDate' })
  async approveLeaveByBody(
    @Body('id') id: string,
    @Body('email') email: string,
    @Body('fromDate') fromDate: string,
    @Query('email') qEmail: string,
    @Query('fromDate') qFromDate: string,
    @CurrentUser() user: any,
    @Req() rq: any,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    const targetEmail = email || qEmail;
    const targetDate = fromDate || qFromDate;
    const resolvedId = await this.service.resolveLeaveRequestId(id || '', orgId, targetEmail, targetDate);
    await this.service.assertCanReview(resolvedId, orgId, user, rq.userPermissions);
    return this.service.reviewLeave(resolvedId, user.id, orgId, 'APPROVED');
  }

  @Patch('reject')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  @ApiOperation({ summary: 'Reject a pending leave application by email and fromDate' })
  async rejectLeaveByBody(
    @Body('id') id: string,
    @Body('email') email: string,
    @Body('fromDate') fromDate: string,
    @Body('rejectNote') rejectNote: string,
    @Query('email') qEmail: string,
    @Query('fromDate') qFromDate: string,
    @CurrentUser() user: any,
    @Req() rq: any,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    const targetEmail = email || qEmail;
    const targetDate = fromDate || qFromDate;
    const resolvedId = await this.service.resolveLeaveRequestId(id || '', orgId, targetEmail, targetDate);
    await this.service.assertCanReview(resolvedId, orgId, user, rq.userPermissions);
    return this.service.reviewLeave(resolvedId, user.id, orgId, 'REJECTED', rejectNote);
  }

  @Patch(':id/approve')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  async approveLeave(
    @Param('id') id: string,
    @Body('email') email: string,
    @Body('fromDate') fromDate: string,
    @Query('email') qEmail: string,
    @Query('fromDate') qFromDate: string,
    @CurrentUser() user: any,
    @Req() rq: any,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    const resolvedId = await this.service.resolveLeaveRequestId(id, orgId, email || qEmail, fromDate || qFromDate);
    await this.service.assertCanReview(resolvedId, orgId, user, rq.userPermissions);
    return this.service.reviewLeave(resolvedId, user.id, orgId, 'APPROVED');
  }

  @Patch(':id/reject')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  async rejectLeave(
    @Param('id') id: string,
    @Body('email') email: string,
    @Body('fromDate') fromDate: string,
    @Body('rejectNote') rejectNote: string,
    @Query('email') qEmail: string,
    @Query('fromDate') qFromDate: string,
    @CurrentUser() user: any,
    @Req() rq: any,
    @OrgId() orgId: string,
  ) {
    this.requireOrg(orgId);
    const resolvedId = await this.service.resolveLeaveRequestId(id, orgId, email || qEmail, fromDate || qFromDate);
    await this.service.assertCanReview(resolvedId, orgId, user, rq.userPermissions);
    return this.service.reviewLeave(resolvedId, user.id, orgId, 'REJECTED', rejectNote);
  }

  @Patch(':id/review-partial')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  async reviewLeavePartial(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Req() rq: any,
    @OrgId() orgId: string,
    @Body('dayStatuses') dayStatuses: Record<string, 'APPROVED' | 'REJECTED' | 'PENDING'>,
    @Body('rejectNote') rejectNote?: string,
  ) {
    this.requireOrg(orgId);
    await this.service.assertCanReview(id, orgId, user, rq.userPermissions);
    return this.service.reviewLeavePartial(id, user.id, orgId, dayStatuses, rejectNote);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel own leave request' })
  cancelLeave(@Param('id') id: string, @CurrentUser() user: any, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.cancelLeave(id, user.employeeId, orgId);
  }

  @Patch(':id/withdraw')
  @RequiresScope('leaves:write')
  @RequirePermissions('leaves:approve')
  @ApiOperation({ summary: 'HR withdraws/cancels an already approved or rejected request' })
  async withdrawLeave(@Param('id') id: string, @CurrentUser() user: any, @Req() rq: any, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    await this.service.assertCanReview(id, orgId, user, rq.userPermissions);
    return this.service.withdrawLeave(id, user.id, orgId);
  }


  @Post('policies/allocate/employee')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Allocate leave balances for a specific employee (with pro-rata support)' })
  allocateEmployeeBalances(
    @OrgId() orgId: string,
    @Body() body: {
      employeeId: string;
      year: number;
      allocations: Array<{ policyId: string; leaveType: string; days: number }>;
    },
  ) {
    this.requireOrg(orgId);
    return this.service.allocateEmployeeBalances(body.employeeId, body.year, body.allocations, orgId);
  }

  @Post('policies/allocate/bulk')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Allocate leave balances for multiple selected employees' })
  allocateBulkBalances(
    @OrgId() orgId: string,
    @Body() body: {
      employeeIds: string[];
      year: number;
      allocations: Array<{ policyId: string; leaveType: string; days?: number }>;
    },
  ) {
    this.requireOrg(orgId);
    return this.service.allocateBulkBalances(body.employeeIds, body.year, body.allocations, orgId);
  }

  @Get('import-template')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Download Excel sample template for leave balances import' })
  async downloadImportTemplate(
    @OrgId() orgId: string,
    @Res() res: Response,
  ) {
    this.requireOrg(orgId);
    const buffer = await this.service.generateLeaveImportTemplate(orgId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="leave_import_template.xlsx"');
    return res.send(buffer);
  }

  @Post('preview-import-excel')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Preview and validate Excel leave balances file before import' })
  async previewImportExcel(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('year') year?: string,
  ) {
    this.requireOrg(orgId);
    const targetYear = year ? parseInt(year, 10) : undefined;
    return this.service.previewLeavesFromExcel(file, orgId, targetYear);
  }

  @Post('import-excel')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Import leave balances from Excel file' })
  async importExcel(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query('year') year?: string,
  ) {
    this.requireOrg(orgId);
    const targetYear = year ? parseInt(year, 10) : undefined;
    return this.service.importLeavesFromExcel(file, orgId, targetYear);
  }

  // ── Leave Requests Excel Import ──────────────────────────────────────────

  @Get('download-requests-import-template')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @ApiOperation({ summary: 'Download Excel sample template for leave requests import' })
  async downloadRequestsImportTemplate(
    @OrgId() orgId: string,
    @Res() res: Response,
  ) {
    this.requireOrg(orgId);
    const buffer = await this.service.generateLeaveRequestsImportTemplate(orgId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="leave_requests_import_template.xlsx"');
    return res.send(buffer);
  }

  @Post('preview-import-requests-excel')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Preview and validate Excel leave requests file before import' })
  async previewImportRequestsExcel(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.requireOrg(orgId);
    return this.service.previewLeaveRequestsFromExcel(file, orgId);
  }

  @Post('import-requests-excel')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Import leave requests from Excel file' })
  async importRequestsExcel(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: any,
  ) {
    this.requireOrg(orgId);
    return this.service.importLeaveRequestsFromExcel(file, orgId, user);
  }

  // ── Calendar ──────────────────────────────────────────────────────────────

  @Get('calendar')
  @ApiOperation({ summary: 'Team leave calendar' })
  getTeamCalendar(
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    this.requireOrg(orgId);
    const now = new Date();
    return this.service.getTeamCalendar(orgId, +(month || now.getMonth() + 1), +(year || now.getFullYear()));
  }

  // ── Holidays ──────────────────────────────────────────────────────────────

  @Get('holidays')
  getHolidays(@OrgId() orgId: string, @Query('year') year?: string) {
    this.requireOrg(orgId);
    return this.service.getHolidays(orgId, year ? +year : undefined);
  }

  @Post('holidays')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  addHoliday(
    @OrgId() orgId: string,
    @Body() body: { name: string; date: string; restricted?: boolean },
  ) {
    this.requireOrg(orgId);
    return this.service.addHoliday(orgId, body.name, body.date, body.restricted);
  }

  @Delete('holidays/:id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @RequirePermissions('leaves:manage')
  removeHoliday(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.removeHoliday(id, orgId);
  }
}
