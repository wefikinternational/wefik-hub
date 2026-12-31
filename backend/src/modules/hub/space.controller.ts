import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Patch, Post, Put, Res, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { BoxService, Upload } from './box.service';
import { fields, FILES, Id, SignedInGuard } from './hub.controller';
import { NotesService } from './notes.service';
import { VaultService } from './vault.service';

/** What belongs to one person: the vault and the notepad. The key of the open vault comes in the x-vault header. */
@ApiExcludeController()
@UseGuards(JwtAuthGuard, RolesGuard, SignedInGuard)
@Controller('hub')
export class SpaceController {
  constructor(private vault: VaultService, private notes: NotesService, private box: BoxService) {}

  @Get('vault') list(@CurrentUser() u: any) { return this.vault.list(u); }
  @Post('vault/unlock') @HttpCode(200) unlock(@CurrentUser() u: any, @Body('password') password: unknown) { return this.vault.unlock(u, password); }
  @Post('vault') @UseInterceptors(FILES(1)) add(@CurrentUser() u: any, @Body('data') data: string, @UploadedFiles() files: Upload[]) { return this.vault.create(u, fields(data), files ?? []); }
  @Get('vault/:id/open') @Header('Cache-Control', 'no-store') open(@CurrentUser() u: any, @Param('id', Id()) id: string, @Headers('x-vault') key?: string) { return this.vault.open(u, id, key); }
  @Get('vault/:id/file') async file(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response, @Headers('x-vault') key?: string) { await this.box.send(res, await this.vault.file(u, id, key)); }
  @Get('vault/:id/opens') @Roles(Role.ORG_ADMIN, Role.HR_MANAGER) opens(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.vault.opens(u, id); }
  @Patch('vault/:id') @UseInterceptors(FILES(1)) change(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body('data') data: string, @UploadedFiles() files: Upload[], @Headers('x-vault') key?: string) { return this.vault.change(u, id, fields(data), files ?? [], key); }
  @Delete('vault/:id') remove(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.vault.remove(u, id); }

  @Get('notes') @Header('Cache-Control', 'no-store') allNotes(@CurrentUser() u: any) { return this.notes.list(u); }
  @Post('notes') note(@CurrentUser() u: any, @Body() d: any) { return this.notes.create(u, d); }
  @Put('notes/:id') @HttpCode(200) save(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: any) { return this.notes.change(u, id, d); }
  @Delete('notes/:id') drop(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.notes.remove(u, id); }
}
