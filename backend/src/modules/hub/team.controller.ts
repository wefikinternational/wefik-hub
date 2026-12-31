import { Body, Controller, Delete, Get, Header, Param, ParseIntPipe, Patch, Post, Put, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { IS_PUBLIC_KEY, JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { BoardService } from './board.service';
import { CareersService } from './careers.service';
import { FirstDaysService } from './first-days.service';
import { Id, SignedInGuard } from './hub.controller';
import { QuestionsService } from './questions.service';

const HR = [Role.ORG_ADMIN, Role.HR_MANAGER] as const;

/** wefik.in asks here whether a question really came from this server (see CareersService). */
@ApiExcludeController()
@Controller('learning/hr-link')
export class HrLinkController {
  constructor(private careers: CareersService) {}
  @SetMetadata(IS_PUBLIC_KEY, true) @Get('confirm/:word') @Header('Cache-Control', 'no-store')
  confirm(@Param('word') word: string) { return this.careers.confirm(word); }
}

/** Jobs and referrals, questions to HR, and the first days of new joiners. */
@ApiExcludeController()
@UseGuards(JwtAuthGuard, RolesGuard, SignedInGuard)
@Controller('hub')
export class TeamController {
  constructor(private careers: CareersService, private questions: QuestionsService, private days: FirstDaysService, private board: BoardService) {}

  @Get('board') @Roles(...HR) everything(@CurrentUser() u: any) { return this.board.today(u.orgId); }

  @Get('careers') jobs(@CurrentUser() u: any) { return this.careers.jobs(u); }
  @Post('careers/jobs') @Roles(...HR) job(@CurrentUser() u: any, @Body() d: any) { return this.careers.saveJob(u, d); }
  @Put('careers/jobs/:slug/reward') @Roles(...HR) reward(@CurrentUser() u: any, @Param('slug') slug: string, @Body('amount', ParseIntPipe) amount: number) { return this.careers.setReward(u, slug, amount); }
  @Post('careers/refer') refer(@CurrentUser() u: any, @Body() d: any) { return this.careers.refer(u, d); }
  @Get('careers/mine') mine(@CurrentUser() u: any) { return this.careers.mine(u); }
  @Get('careers/fresh') @Roles(...HR) fresh(@CurrentUser() u: any) { return this.careers.fresh(u); }
  @Get('careers/candidates') @Roles(...HR) @Header('Cache-Control', 'no-store') candidates(@CurrentUser() u: any) { return this.careers.candidates(u); }
  @Post('careers/candidates') @Roles(...HR) move(@CurrentUser() u: any, @Body() d: any) { return this.careers.move(u, d); }
  @Post('careers/resume') @Roles(...HR) resume(@CurrentUser() u: any, @Body('id') id: string) { return this.careers.resume(u, id); }
  @Post('careers/referrals/pay') @Roles(...HR) pay(@CurrentUser() u: any, @Body() d: any) { return this.careers.pay(u, d?.id, d?.paid !== false); }

  @Get('questions') list(@CurrentUser() u: any) { return this.questions.list(u); }
  @Post('questions') ask(@CurrentUser() u: any, @Body() d: any) { return this.questions.ask(u, d); }
  @Get('questions/:id') open(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.questions.open(u, id); }
  @Post('questions/:id/messages') write(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body('text') t: any) { return this.questions.write(u, id, t); }
  @Patch('questions/:id') solve(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: any) { return this.questions.solve(u, id, d?.solved === true); }

  @Get('first-days/me') myDays(@CurrentUser() u: any) { return this.days.mine(u); }
  @Get('first-days/steps') @Roles(...HR) steps(@CurrentUser() u: any) { return this.days.steps(u.orgId); }
  @Put('first-days/steps') @Roles(...HR) setSteps(@CurrentUser() u: any, @Body() d: any) { return this.days.setSteps(u.orgId, d?.steps); }
  @Get('first-days') @Roles(...HR) everybody(@CurrentUser() u: any) { return this.days.all(u.orgId); }
  @Post('first-days/start') @Roles(...HR) start(@CurrentUser() u: any, @Body('employeeId', Id()) id: string) { return this.days.start(u.orgId, id); }
  @Patch('first-days/items/:id') tick(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() d: any) { return this.days.tick(u, id, d?.done === true); }
  @Delete('first-days/:id') @Roles(...HR) stop(@CurrentUser() u: any, @Param('id', Id()) id: string) { return this.days.stop(u.orgId, id); }
}
