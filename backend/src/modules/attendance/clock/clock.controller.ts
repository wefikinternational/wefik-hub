import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { OrgId } from '../../../common/decorators/org-context.decorator';
import { RequireAnyPermission } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { ApiScopeGuard, RequiresScope } from '../../../common/guards/api-scope.guard';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ClockService, isHr } from './clock.service';

/** One picture from the phone's camera; the phone makes it small before sending. */
export const PHOTO = FileInterceptor('photo', { storage: memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1 } });

class PersonDto { @IsUUID() employeeId: string; }
class DecideDto { @IsBoolean() ok: boolean; @IsOptional() @IsString() @MaxLength(300) note?: string; }
class ReviewDto { @IsOptional() @IsISO8601() checkOut?: string; }
class RuleDto {
  @IsIn(['ORG', 'TYPE', 'DEPARTMENT', 'PERSON']) scope: string;
  @IsOptional() @IsString() @MaxLength(60) target?: string;
  @IsOptional() @IsIn(['NONE', 'CODE', 'APPROVAL']) permission?: string | null;
  @IsOptional() @IsBoolean() photoIn?: boolean | null;
  @IsOptional() @IsBoolean() photoOut?: boolean | null;
  @IsOptional() @IsBoolean() pause?: boolean | null;
  @IsOptional() @IsBoolean() dayNote?: boolean | null;
  @IsOptional() @IsISO8601() photoOffUntil?: string | null;
}
const Id = () => new ParseUUIDPipe({ version: undefined });

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, ApiScopeGuard)
@Controller('attendance/clock')
export class ClockController {
  constructor(private clock: ClockService) {}

  @Get('me') @RequiresScope('attendance:read')
  me(@CurrentUser() u: any, @OrgId() org: string) { return this.clock.status(u.employeeId, org); }

  @Post('pause') @RequiresScope('attendance:write')
  pause(@CurrentUser() u: any, @OrgId() org: string) { return this.clock.pause(u.employeeId, org); }

  @Post('resume') @RequiresScope('attendance:write')
  resume(@CurrentUser() u: any, @OrgId() org: string) { return this.clock.resume(u.employeeId, org); }

  @Post('ask') @RequiresScope('attendance:write')
  ask(@CurrentUser() u: any, @OrgId() org: string) { return this.clock.ask(u.employeeId, org); }

  // ── HR, and a manager for the own team ──
  @Get('board')
  @RequireAnyPermission('attendance:view', 'attendance:view_team')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.REPORTING_MANAGER)
  board(@CurrentUser() u: any, @OrgId() org: string, @Req() req: any) { return this.clock.board(org, this.team(u, req)); }

  @Get('review')
  @RequireAnyPermission('attendance:view', 'attendance:view_team')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  toReview(@OrgId() org: string) { return this.clock.toReview(org); }

  @Post('review/:id') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  review(@CurrentUser() u: any, @OrgId() org: string, @Param('id', Id()) id: string, @Body() dto: ReviewDto) { return this.clock.review(u, org, id, dto.checkOut); }

  @Post('code') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  code(@CurrentUser() u: any, @OrgId() org: string, @Body() dto: PersonDto) { return this.clock.createCode(u, org, dto.employeeId); }

  @Post('let-in') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  letIn(@CurrentUser() u: any, @OrgId() org: string, @Body() dto: PersonDto) { return this.clock.letIn(u, org, dto.employeeId); }

  @Post('requests/:id') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  decide(@CurrentUser() u: any, @OrgId() org: string, @Param('id', Id()) id: string, @Body() dto: DecideDto) { return this.clock.decide(u, org, id, dto.ok, dto.note); }

  @Get('rules') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  rules(@OrgId() org: string) { return this.clock.rules(org); }

  @Put('rules') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  setRule(@CurrentUser() u: any, @OrgId() org: string, @Body() dto: RuleDto) { return this.clock.setRule(u, org, dto as any); }

  @Get('photo/:id/:which') @RequiresScope('attendance:read')
  async photo(@CurrentUser() u: any, @OrgId() org: string, @Req() req: any, @Param('id', Id()) id: string, @Param('which') which: string, @Res() res: Response) {
    if (which !== 'in' && which !== 'out') throw new BadRequestException();
    const { buffer, type } = await this.clock.photo(u, req.userPermissions || [], org, id, which);
    res.set({ 'Content-Type': type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
    res.send(buffer);
  }

  private team(u: any, req: any): string | undefined {
    const p: string[] = req.userPermissions || [];
    return isHr(u) || p.includes('attendance:view') || p.includes('ADMIN_OVERRIDE') ? undefined : u.employeeId ?? 'none';
  }
}
