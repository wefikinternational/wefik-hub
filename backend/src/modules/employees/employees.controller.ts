import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query,
  UseGuards, UseInterceptors, ForbiddenException, NotFoundException, BadRequestException,
  UploadedFile, Res, Req, SetMetadata,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { LogJobChangeDto } from './dto/log-job-change.dto';
import { FilterEmployeeDto } from './dto/filter-employee.dto';
import { AuditInterceptor, Audit } from '../../common/interceptors/audit.interceptor';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { EmployeeImportService } from './employee-import.service';
import type { Response, Request } from 'express';
import { EmployeeLimitGuard } from '../../common/guards/plan.guard';
import { ApiScopeGuard, RequiresScope } from '../../common/guards/api-scope.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RequirePermissions, RequireAnyPermission } from '../../common/decorators/permissions.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role, EmployeeStatus } from '@prisma/client';
import { StorageService } from '../storage/storage.service';
import * as path from 'path';


/** Fields an employee may change on their own profile (everything else is HR's). */
const SELF_EDITABLE = new Set([
  'personalEmail', 'mobile', 'dob', 'gender', 'bloodGroup', 'profilePhoto',
  'address', 'city', 'state', 'pincode',
  'permanentAddress', 'permanentCity', 'permanentState', 'permanentPincode',
  'emergencyName', 'emergencyPhone', 'emergencyRelation', 'emergencyContacts',
]);
@ApiTags('Employees')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller('employees')
export class EmployeesController {
  constructor(
    private service: EmployeesService,
    private importService: EmployeeImportService,
    private storage: StorageService,
  ) { }

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException('Super Admin must select an organization first');
  }

  @Post()
  @RequiresScope('employees:write')
  @UseGuards(EmployeeLimitGuard)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'CREATE', entity: 'Employee', getLabel: (r) => `${r?.firstName} ${r?.lastName}` })
  @RequirePermissions('employees:create')
  create(@OrgId() orgId: string, @Body() dto: CreateEmployeeDto) {
    this.requireOrg(orgId);
    return this.service.create(orgId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List employees with filters' })
  @RequireAnyPermission('employees:view', 'employees:view_team', 'attendance:view', 'attendance:view_team', 'leaves:view', 'leaves:view_team', 'payroll:view')
  findAll(
    @OrgId() orgId: string,
    @Query() filters: FilterEmployeeDto,
    @Req() req: Request,
  ) {
    this.requireOrg(orgId);
    const user = (req as any).user;
    const permissions = (req as any).userPermissions || [];

    const canViewAll = permissions.includes('employees:view') || permissions.includes('ADMIN_OVERRIDE');

    return this.service.findAll(orgId, filters, { user, canViewAll });
  }

  @Get('stats')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  getStats(@OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getDirectoryStats(orgId);
  }

  @Get('me')
  @RequiresScope('employees:read')
  @ApiOperation({ summary: 'Get profile of logged-in employee or search by email query parameter' })
  async getMyProfile(
    @CurrentUser() user: any,
    @OrgId() orgId: string,
    @Query('email') email?: string,
    @Req() req?: Request,
  ) {
    this.requireOrg(orgId);

    if (email && email.trim()) {
      const permissions = (req as any)?.userPermissions || [];
      const isAdmin = permissions.includes('ADMIN_OVERRIDE');
      const canViewAll = isAdmin || permissions.includes('employees:view') || permissions.includes('employees:edit');

      const emp = await this.service.findByEmail(email.trim(), orgId);

      if (!canViewAll) {
        if (emp.id === user.employeeId) {
          // OK to view self
        } else if (permissions.includes('employees:view_team') && emp.reportsToId === user.employeeId) {
          // OK to view direct reports
        } else {
          throw new ForbiddenException('You do not have permission to view this employee');
        }
      }
      return emp;
    }

    if (!user.employeeId) return { message: 'No employee profile linked to this account' };
    return this.service.findOne(user.employeeId, orgId);
  }


  @Get('import/template')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Download import template xlsx' })
  async downloadTemplate(@OrgId() orgId: string, @Res() res: Response) {
    // Get custom field labels
    const customFields = await this.service['prisma'].customField.findMany({
      where: { orgId, resource: 'Employee', isActive: true },
      select: { label: true },
      orderBy: { sortOrder: 'asc' },
    });
    const buffer = this.importService.generateTemplate(customFields.map(f => f.label));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="wefikhr_employee_import_template.xlsx"');
    res.send(buffer);
  }


  @Post('import/preview')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Preview import — validate without saving' })
  async previewImport(@OrgId() orgId: string, @UploadedFile() file: Express.Multer.File): Promise<any> {
    if (!file) throw new ForbiddenException('No file uploaded');
    const rows = this.importService.parseFile(file.buffer, file.mimetype);
    const customFields = await this.service['prisma'].customField.findMany({
      where: { orgId, resource: 'Employee', isActive: true },
      select: { fieldKey: true, label: true, fieldType: true, isRequired: true },
    });
    const result = await this.importService.importRows(orgId, rows, customFields, { skipErrors: true, dryRun: true });
    return result;
  }


  @Post('import')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Import employees from xlsx/csv' })
  async importEmployees(@OrgId() orgId: string, @UploadedFile() file: Express.Multer.File): Promise<any> {
    if (!file) throw new ForbiddenException('No file uploaded');
    const rows = this.importService.parseFile(file.buffer, file.mimetype);
    const customFields = await this.service['prisma'].customField.findMany({
      where: { orgId, resource: 'Employee', isActive: true },
      select: { fieldKey: true, label: true, fieldType: true, isRequired: true },
    });
    return this.importService.importRows(orgId, rows, customFields, { skipErrors: true });
  }

  @Get('profile-photo')
  @SetMetadata('isPublic', true)
  async getProfilePhoto(
    @Query('key') rawKey: string,
    @Res() res: Response,
  ) {
    if (!rawKey) throw new ForbiddenException('Missing key parameter');
    const key = decodeURIComponent(rawKey);
    if (!key.includes('/avatar/')) throw new ForbiddenException('Access denied - Controller (key: ' + key + ')');

    // Photos on Cloudinary are served straight from its CDN.
    const cdn = this.storage.publicUrl(key);
    if (cdn) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.redirect(302, cdn);
    }

    try {
      const buffer = await this.storage.getBuffer(key);
      const ext = path.extname(key).toLowerCase();
      let contentType = 'image/jpeg';
      if (ext === '.png') contentType = 'image/png';
      else if (ext === '.webp') contentType = 'image/webp';
      else if (ext === '.gif') contentType = 'image/gif';
      else if (ext === '.svg') contentType = 'image/svg+xml';

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (err) {
      throw new NotFoundException('Profile photo not found');
    }
  }


  @Get(':id')
  // No response cache here: the cache key is the URL only, so one user's
  // (permission-filtered) answer would be served to another.
  @RequiresScope('employees:read')
  async findOne(@Param('id') id: string, @OrgId() orgId: string, @Req() req: Request) {
    this.requireOrg(orgId);

    const permissions = (req as any).userPermissions || [];
    const user = (req as any).user;
    const isAdmin = permissions.includes('ADMIN_OVERRIDE');
    const canViewAll = isAdmin || permissions.includes('employees:view') || permissions.includes('employees:edit');

    const emp = await this.service.findOne(id, orgId);

    if (!canViewAll) {
      if (emp.id === user.employeeId) {
        // OK to view self
      } else if (permissions.includes('employees:view_team') && emp.reportsToId === user.employeeId) {
        // OK to view direct reports
      } else {
        throw new ForbiddenException('You do not have permission to view this employee');
      }
    }

    return emp;
  }

  @Patch(':id')
  @RequiresScope('employees:write')
  @UseInterceptors(FileInterceptor('profilePhoto', { storage: memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }), AuditInterceptor)
  @Audit({ action: 'UPDATE', entity: 'Employee', getLabel: (r) => `${r?.firstName} ${r?.lastName}` })
  async update(
    @Param('id') id: string,
    @OrgId() orgId: string,
    @Req() req: Request,
    @Body() dto: UpdateEmployeeDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    this.requireOrg(orgId);

    const user = (req as any).user;
    const permissions = (req as any).userPermissions || [];
    const isAdmin = permissions.includes('ADMIN_OVERRIDE');
    const canEditAll = isAdmin || permissions.includes('employees:edit');

    if (!canEditAll) {
      if (!user?.employeeId || id !== user.employeeId) {
        throw new ForbiddenException('You do not have permission to edit this employee');
      }
      // Self-service: only personal details. Job, reporting, work email, account
      // and custom fields stay with HR.
      for (const k of Object.keys(dto)) {
        if (!SELF_EDITABLE.has(k)) delete (dto as any)[k];
      }
    }

    if (typeof dto.emergencyContacts === 'string') {
      try { dto.emergencyContacts = JSON.parse(dto.emergencyContacts); } catch { }
    }

    // Prevent accidental '[object Object]' strings from buggy clients
    if (dto.profilePhoto === '[object Object]') {
      delete dto.profilePhoto;
    }

    if (file) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) {
        throw new BadRequestException('Profile photo must be PNG, JPG or WEBP');
      }
      const folder = `orgs/${orgId}/employees/${id}/avatar`;
      const stored = await this.storage.upload({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        folder,
        publicImage: true,
      });
      dto.profilePhoto = `/api/v1/employees/profile-photo?key=${encodeURIComponent(stored.key)}`;
    }

    return this.service.update(id, orgId, dto);
  }

  @Patch(':id/status')
  @RequirePermissions('employees:edit')
  updateStatus(
    @Param('id') id: string,
    @OrgId() orgId: string,
    @Body('status') status: EmployeeStatus,
  ) {
    this.requireOrg(orgId);
    return this.service.updateStatus(id, orgId, status);
  }

  @Post(':id/reset-password')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'UPDATE', entity: 'Employee', getLabel: () => 'Reset Password' })
  resetPassword(
    @Param('id') id: string,
    @OrgId() orgId: string,
    @Body('sendTo') sendTo?: 'WORK' | 'PERSONAL' | 'BOTH',
    @CurrentUser() user?: any,
  ) {
    this.requireOrg(orgId);
    return this.service.resetPassword(id, orgId, sendTo, user);
  }

  @Post(':id/job-change')
  @RequiresScope('employees:write')
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'JOB_CHANGE', entity: 'Employee' })
  @RequirePermissions('employees:edit')
  logJobChange(
    @Param('id') id: string,
    @OrgId() orgId: string,
    @Body() dto: LogJobChangeDto,
    @CurrentUser() user: any
  ) {
    this.requireOrg(orgId);
    return this.service.logJobChange(id, orgId, dto, user.id ?? user.sub);
  }

  @Delete(':id')
  @RequirePermissions('employees:delete')
  @UseInterceptors(AuditInterceptor)
  @Audit({ action: 'DELETE', entity: 'Employee', getLabel: (r) => `${r?.firstName} ${r?.lastName}` })
  remove(@Param('id') id: string, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.remove(id, orgId);
  }
}
