import { isHrSide } from '../../common/tenant/tenant.util';
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ForbiddenException,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { AttendanceService } from "./attendance.service";
import { AttendanceImportService } from "./attendance-import.service";
import { ClockService } from "./clock/clock.service";
import { PHOTO } from "./clock/clock.controller";
import { CheckInDto } from "./dto/checkin.dto";
import { RegularizeDto, ReviewRegularizeDto } from "./dto/regularize.dto";
import {
  StartTrackerDto,
  UpdateTrackerDto,
} from "./dto/tracker-attendance.dto";
import { BulkManualAttendanceDto } from "./dto/bulk-manual.dto";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import {
  ApiScopeGuard,
  RequiresScope,
} from "../../common/guards/api-scope.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireAnyPermission } from "../../common/decorators/permissions.decorator";
import { OrgId } from "../../common/decorators/org-context.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Role, AttendanceStatus } from "@prisma/client";

@ApiTags("Attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller("attendance")
export class AttendanceController {
  constructor(
    private service: AttendanceService,
    private importService: AttendanceImportService,
    private clock: ClockService,
  ) {}

  private requireOrg(orgId: string) {
    if (!orgId) throw new ForbiddenException("No organization context");
  }

  @Post("check-in")
  @RequiresScope("attendance:read")
  @UseInterceptors(PHOTO)
  checkIn(@CurrentUser() user: any, @OrgId() orgId: string, @Body() dto: CheckInDto, @Req() req: any, @UploadedFile() photo?: Express.Multer.File) {
    this.requireOrg(orgId);
    return this.forOthers(user, dto, req)
      ? this.service.checkIn(dto.employeeId || user.employeeId, orgId, dto)
      : this.clock.start(user.employeeId, orgId, dto, photo?.buffer);
  }

  @Post("check-out")
  @RequiresScope("attendance:read")
  @UseInterceptors(PHOTO)
  checkOut(@CurrentUser() user: any, @OrgId() orgId: string, @Body() dto: CheckInDto, @Req() req: any, @UploadedFile() photo?: Express.Multer.File) {
    this.requireOrg(orgId);
    return this.forOthers(user, dto, req)
      ? this.service.checkOut(dto.employeeId || user.employeeId, orgId, dto)
      : this.clock.stop(user.employeeId, orgId, dto, photo?.buffer);
  }

  /** HR and API keys may clock in somebody else, without the checks for the person. Everybody else only themselves. */
  private forOthers(user: any, dto: CheckInDto, req: any): boolean {
    // The address comes from the proxy, never from the request body.
    dto.ipAddress = (req.headers["x-forwarded-for"] || req.ip)?.toString().split(",")[0].trim();
    const own = (!dto.employeeId || dto.employeeId === user.employeeId) && (!dto.email || dto.email.trim().toLowerCase() === String(user.email ?? "").toLowerCase());
    if (own && !user.isApiKey) { dto.employeeId = undefined; dto.email = undefined; return false; }
    if (!user.isApiKey && ![Role.ORG_ADMIN, Role.HR_MANAGER].includes(user.role)) throw new ForbiddenException("You can only clock in and out for yourself");
    return true;
  }

  @Get("mobile/status")
  @RequiresScope("attendance:read")
  @ApiOperation({
    summary: "Mobile app: get today status, shift info, and last 7 days",
  })
  async getMobileStatus(@CurrentUser() user: any, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    const [today, shift, recent] = await Promise.all([
      this.service.getMyTodayRecord(user.employeeId),
      this.service.getEmployeeShiftInfo(user.employeeId),
      this.service.getRecentAttendance(user.employeeId, 7),
    ]);
    return { today, shift, recent };
  }

  @Get("my/today")
  @RequiresScope("attendance:read")
  @ApiOperation({ summary: "Get my today's attendance record" })
  getMyToday(@CurrentUser() user: any, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getMyTodayRecord(user.employeeId);
  }

  @Get("my/shift")
  @ApiOperation({ summary: "Get my current assigned shift" })
  getMyShift(@CurrentUser() user: any, @OrgId() orgId: string) {
    this.requireOrg(orgId);
    return this.service.getMyShiftInfo(user.employeeId);
  }

  @Get("today")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  getTodaySummary(
    @OrgId() orgId: string,
    @Query("reportsToId") reportsToId?: string,
  ) {
    this.requireOrg(orgId);
    return this.service.getTodaySummary(orgId, reportsToId);
  }

  @Get("daily")
  @RequireAnyPermission("attendance:view", "attendance:view_team")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  getDailyAttendance(
    @OrgId() orgId: string,
    @Req() req: any,
    @Query("date") date: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    this.requireOrg(orgId);
    const user = req.user;
    const permissions = req.userPermissions || [];
    const canViewAll =
      permissions.includes("attendance:view") ||
      permissions.includes("ADMIN_OVERRIDE");
    let reportsToId = undefined;
    if (!canViewAll && user?.employeeId) {
      reportsToId = user.employeeId;
    }

    return this.service.getOrgAttendance(
      orgId,
      date || new Date().toISOString().split("T")[0],
      +(page || 1),
      +(limit || 30),
      reportsToId,
    );
  }

  @Get("my")
  getMyAttendance(
    @CurrentUser() user: any,
    @OrgId() orgId: string,
    @Query("month") month?: string,
    @Query("year") year?: string,
  ) {
    this.requireOrg(orgId);
    const now = new Date();
    return this.service.getEmployeeAttendance(
      user.employeeId,
      orgId,
      +(month || now.getMonth() + 1),
      +(year || now.getFullYear()),
    );
  }

  @Get("employee/:employeeId")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  getEmployeeAttendance(
    @Param("employeeId") employeeId: string,
    @OrgId() orgId: string,
    @Query("month") month?: string,
    @Query("year") year?: string,
  ) {
    this.requireOrg(orgId);
    const now = new Date();
    return this.service.getEmployeeAttendance(
      employeeId,
      orgId,
      +(month || now.getMonth() + 1),
      +(year || now.getFullYear()),
    );
  }

  @Post("manual")
  @RequiresScope("attendance:write")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  markManual(
    @OrgId() orgId: string,
    @Body()
    body: {
      employeeId: string;
      date: string;
      status: AttendanceStatus;
      note?: string;
      checkIn?: string | null;
      checkOut?: string | null;
      shiftId?: string | null;
    },
  ) {
    this.requireOrg(orgId);
    return this.service.markManual(
      orgId,
      body.employeeId,
      body.date,
      body.status,
      body.note,
      body.checkIn,
      body.checkOut,
      body.shiftId,
    );
  }

  @Post("bulk-manual")
  @RequiresScope("attendance:write")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  bulkMarkManual(
    @OrgId() orgId: string,
    @Body() body: BulkManualAttendanceDto,
  ) {
    this.requireOrg(orgId);
    return this.service.bulkMarkManual(
      orgId,
      body.employeeIds,
      body.startDate,
      body.endDate,
      body.status,
      body.note,
      body.checkIn,
      body.checkOut,
      body.shiftId,
    );
  }

  // ── Excel import of attendance history (HR / Admin) ──
  @Get("import-template")
  @RequiresScope("attendance:read")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  async downloadImportTemplate(@OrgId() orgId: string, @Res() res: Response) {
    this.requireOrg(orgId);
    const buffer = await this.importService.generateTemplate(orgId);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="attendance_import_template.xlsx"',
    );
    return res.send(buffer);
  }

  @Post("import/preview")
  @RequiresScope("attendance:write")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async previewImport(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.requireOrg(orgId);
    const r = await this.importService.preview(file, orgId);
    return {
      ...r,
      rowPreviews: r.rowPreviews.map(({ _calc, ...rest }: any) => rest),
    };
  }

  @Post("import")
  @RequiresScope("attendance:write")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  async importAttendance(
    @OrgId() orgId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    this.requireOrg(orgId);
    return this.importService.import(file, orgId);
  }

  @Post("regularize")
  requestRegularization(
    @CurrentUser() user: any,
    @OrgId() orgId: string,
    @Body() dto: RegularizeDto,
  ) {
    this.requireOrg(orgId);
    return this.service.requestRegularization(user.employeeId, orgId, dto);
  }

  @Get("regularize/pending")
  @RequireAnyPermission("attendance:view", "attendance:view_team")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  getPendingRegularizations(@OrgId() orgId: string, @Req() req: any) {
    this.requireOrg(orgId);
    const user = req.user;
    const permissions = req.userPermissions || [];
    const canViewAll =
      permissions.includes("attendance:view") ||
      permissions.includes("ADMIN_OVERRIDE");
    let reportsToId = undefined;
    if (!canViewAll && user?.employeeId) {
      reportsToId = user.employeeId;
    }
    return this.service.getPendingRegularizations(orgId, reportsToId);
  }

  @Patch("regularize/:id/review")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  reviewRegularization(
    @Param("id") id: string,
    @CurrentUser() user: any,
    @Req() req: any,
    @OrgId() orgId: string,
    @Body() dto: ReviewRegularizeDto,
  ) {
    this.requireOrg(orgId);
    return this.service.reviewRegularization(id, user.id, orgId, dto, user, req.userPermissions || []);
  }

  @Get("matrix")
  @RequireAnyPermission("attendance:view", "attendance:view_team")
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  @ApiOperation({ summary: "Monthly attendance matrix for all employees" })
  getMonthlyMatrix(
    @OrgId() orgId: string,
    @Req() req: any,
    @Query("month") month?: string,
    @Query("year") year?: string,
    @Query("departmentId") departmentId?: string,
    @Query("employeeId") employeeId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    this.requireOrg(orgId);
    const now = new Date();

    const user = req.user;
    const permissions = req.userPermissions || [];
    const canViewAll =
      permissions.includes("attendance:view") ||
      permissions.includes("ADMIN_OVERRIDE");
    let reportsToId = undefined;
    if (!canViewAll && user?.employeeId) {
      reportsToId = user.employeeId;
    }

    return this.service.getMonthlyMatrix(
      orgId,
      +(month || now.getMonth() + 1),
      +(year || now.getFullYear()),
      departmentId,
      +(page || 1),
      +(limit || 10),
      employeeId,
      reportsToId,
    );
  }

  // ── Watchme Tracker Integration Endpoints ──────────────────────────────────

  @Post("tracker/start")
  @RequiresScope("attendance:write")
  @ApiOperation({
    summary: "Start or resume a tracker session for an employee",
  })
  startTrackerSession(@Body() dto: StartTrackerDto, @OrgId() orgId: string, @CurrentUser() user: any) {
    this.requireOrg(orgId);
    this.assertTrackerTarget(user, dto?.email);
    return this.service.startTrackerSession(dto, orgId);
  }

  @Patch("tracker/update")
  @RequiresScope("attendance:write")
  @ApiOperation({
    summary: "Update tracker session with cumulative work minutes",
  })
  updateTrackerSession(@Body() dto: UpdateTrackerDto, @OrgId() orgId: string, @CurrentUser() user: any) {
    this.requireOrg(orgId);
    this.assertTrackerTarget(user, dto?.email);
    return this.service.updateTrackerSession(dto, orgId);
  }

  /** Tracker data for others is for HR / API keys; an employee may only report their own. */
  private assertTrackerTarget(user: any, email?: string) {
    if (isHrSide(user)) return;
    if (!email || !user?.email || email.trim().toLowerCase() !== String(user.email).toLowerCase()) {
      throw new ForbiddenException("You can only report your own tracker session");
    }
  }
}
