import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Injectable, CanActivate, ExecutionContext, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsInt } from 'class-validator';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { BoxService, Upload } from './box.service';
import { EventsService } from './events.service';
import { MAX_FILE } from './files';
import { NoticesService } from './notices.service';

/** The hub is for people who signed in to a company, not for API keys. */
@Injectable()
export class SignedInGuard implements CanActivate {
  canActivate(c: ExecutionContext) {
    const u = c.switchToHttp().getRequest().user;
    if (!u?.orgId || u.isApiKey) throw new ForbiddenException('Sign in with your WEFIK account');
    return true;
  }
}
export const FILES = (n: number) => FilesInterceptor('files', n, { storage: memoryStorage(), limits: { fileSize: MAX_FILE, files: n, fieldSize: 200_000 } });
/** Forms with files carry their fields as one JSON text. */
export const fields = (raw: any) => { try { const d = JSON.parse(raw); if (d && typeof d === 'object') return d; } catch { /* below */ } throw new BadRequestException('The form could not be read'); };
export const Id = () => new ParseUUIDPipe();
const HR = [Role.ORG_ADMIN, Role.HR_MANAGER] as const;

class ChoiceDto { @IsInt() choice: number; }
class ComingDto { @IsBoolean() coming: boolean; }
class AllowedDto { @IsInt() allowed: number; }

@ApiExcludeController()
@UseGuards(JwtAuthGuard, RolesGuard, SignedInGuard)
@Controller('hub')
export class HubController {
  constructor(private notices: NoticesService, private events: EventsService, private box: BoxService) {}

  @Get('notices') list(@CurrentUser() u: any) { return this.notices.list(u); }
  @Post('notices') @Roles(...HR) @UseInterceptors(FILES(5))
  post(@CurrentUser() u: any, @Body('data') data: string, @UploadedFiles() files: Upload[]) { return this.notices.create(u, fields(data), files ?? []); }
  @Patch('notices/:id') @Roles(...HR) change(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: any) { return this.notices.change(u, id, d); }
  @Delete('notices/:id') @Roles(...HR) remove(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.notices.remove(u, id); }
  @Get('notices/:id/readers') @Roles(...HR) readers(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.notices.readers(u, id); }
  @Post('notices/:id/remind') @Roles(...HR) remindThem(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.notices.remind(u, id); }
  @Post('notices/:id/read') read(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.notices.read(u, id); }
  @Post('notices/:id/vote') vote(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: ChoiceDto) { return this.notices.vote(u, id, d.choice); }
  @Get('notices/:id/files/:file') async file(@CurrentUser() u: any, @Param('id', Id()) id: string, @Param('file', Id()) file: string, @Res() res: Response) { await this.box.send(res, await this.notices.file(u, id, file)); }

  @Get('calendar') calendar(@CurrentUser() u: any, @Query('from') from: string, @Query('to') to: string) { return this.events.calendar(u, from, to); }
  @Post('events') @Roles(...HR) plan(@CurrentUser() u: any, @Body() d: any) { return this.events.create(u, d); }
  @Patch('events/:id') @Roles(...HR) replan(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: any) { return this.events.change(u, id, d); }
  @Delete('events/:id') @Roles(...HR) cancel(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.events.remove(u, id); }
  @Post('events/:id/reply') reply(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: ComingDto) { return this.events.reply(u, id, d.coming); }
  @Get('events/:id/replies') @Roles(...HR) replies(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.events.replies(u, id); }

  @Put('holidays/allowed') @Roles(...HR) allowed(@CurrentUser() u: any, @Body() d: AllowedDto) { return this.events.setAllowed(u.orgId, d.allowed); }
  @Post('holidays/:id/choose') choose(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.events.choose(u, id); }
  @Delete('holidays/:id/choose') giveBack(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.events.giveBack(u, id); }
  @Get('files-ready') ready() { return { ready: this.box.ready() }; }
}
