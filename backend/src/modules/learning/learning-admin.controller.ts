import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import * as path from 'path';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit, AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { LearningAdminService } from './learning-admin.service';
import { LearningActivityService } from './learning-activity.service';
import { LearningCertificatesService } from './learning-certificates.service';
import { LearningRemindersService } from './learning-reminders.service';
import { sendAssignmentFile, sendPdf } from './learner.controller';
import { NoApiKeyGuard } from './no-api-key.guard';
import {
  ActivityFilterDto,
  CertificateFilterDto,
  RevokeCertificateDto,
  CreateCourseDto,
  EnrollmentFilterDto,
  GradeSubmissionDto,
  LessonDto,
  ManualEnrollDto,
  ModuleDto,
  PathDto,
  QuestionBankDto,
  QuizDrawsDto,
  QuizDto,
  ReorderCourseDto,
  ReviewProofDto,
  RuleDto,
  SyncQuestionsDto,
  UpdateCourseDto,
  UpdateEnrollmentDto,
  UpdateLessonDto,
  UpdatePathDto,
  UpdateQuestionBankDto,
  UpdateQuizDto,
  UpdateRuleDto,
} from './dto/learning.dto';

const VIEW = 'learning:view';
const MANAGE = 'learning:manage';
const GRADE = 'learning:grade';
const REPORTS = 'learning:reports';
const Id = () => new ParseUUIDPipe({ version: undefined });

/** HR / trainer side of Learning (hr.wefik.in). ORG_ADMIN bypasses permission checks. */
@ApiTags('learning-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, NoApiKeyGuard, PermissionsGuard)
@UseInterceptors(AuditInterceptor)
@Controller('learning/admin')
export class LearningAdminController {
  constructor(
    private readonly svc: LearningAdminService,
    private readonly certificates: LearningCertificatesService,
    private readonly reminders: LearningRemindersService,
    private readonly activity: LearningActivityService,
  ) {}

  // ── Certificates ──
  @Get('certificates')
  @RequireAnyPermission(REPORTS, MANAGE, GRADE)
  listCertificates(@CurrentUser() u: any, @Query() q: CertificateFilterDto) {
    return this.certificates.listForOrg(u.orgId, q);
  }

  @Get('certificates/:id/pdf')
  @RequireAnyPermission(REPORTS, MANAGE, GRADE)
  async certificatePdf(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response) {
    const c = await this.certificates.mustGet(u.orgId, id);
    const file = await this.certificates.pdf(c);
    sendPdf(res, file.buffer, file.name);
  }

  @Post('certificates/:id/revoke')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Certificate', getLabel: (r) => `Revoked ${r?.code ?? ''}: ${r?.revokeReason ?? ''}`.trim() })
  revokeCertificate(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: RevokeCertificateDto) {
    return this.certificates.revoke(u, id, dto.reason);
  }

  @Post('certificates/:id/restore')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Certificate', getLabel: (r) => `Restored ${r?.code ?? ''}` })
  restoreCertificate(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.certificates.restore(u.orgId, id);
  }

  // ── Courses ──
  @Get('courses')
  @RequireAnyPermission(VIEW, MANAGE, REPORTS, GRADE)
  listCourses(@CurrentUser() u: any, @Query('status') status?: string, @Query('search') search?: string) {
    return this.svc.listCourses(u.orgId, status, search);
  }

  @Post('courses')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'Course', getLabel: (r) => r?.title })
  createCourse(@CurrentUser() u: any, @Body() dto: CreateCourseDto) {
    return this.svc.createCourse(u, dto);
  }

  @Get('courses/:id')
  @RequireAnyPermission(VIEW, MANAGE, GRADE)
  getCourse(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.getCourse(u.orgId, id);
  }

  @Patch('courses/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Course', getLabel: (r) => r?.title })
  updateCourse(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateCourseDto) {
    return this.svc.updateCourse(u.orgId, id, dto);
  }

  @Delete('courses/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'DELETE', entity: 'Course', getLabel: (r) => r?.title })
  deleteCourse(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteCourse(u.orgId, id);
  }

  @Post('courses/:id/duplicate')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'Course', getLabel: (r) => r?.title })
  duplicate(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.duplicateCourse(u, id);
  }

  @Post('courses/:id/reorder')
  @RequirePermissions(MANAGE)
  reorder(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: ReorderCourseDto) {
    return this.svc.reorder(u.orgId, id, dto);
  }

  // ── Modules & lessons ──
  @Post('courses/:id/modules')
  @RequirePermissions(MANAGE)
  createModule(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: ModuleDto) {
    return this.svc.createModule(u.orgId, id, dto);
  }

  @Patch('modules/:id')
  @RequirePermissions(MANAGE)
  updateModule(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: ModuleDto) {
    return this.svc.updateModule(u.orgId, id, dto);
  }

  @Delete('modules/:id')
  @RequirePermissions(MANAGE)
  deleteModule(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteModule(u.orgId, id);
  }

  @Post('modules/:id/lessons')
  @RequirePermissions(MANAGE)
  createLesson(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: LessonDto) {
    return this.svc.createLesson(u.orgId, id, dto);
  }

  @Patch('lessons/:id')
  @RequirePermissions(MANAGE)
  updateLesson(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateLessonDto) {
    return this.svc.updateLesson(u.orgId, id, dto);
  }

  @Delete('lessons/:id')
  @RequirePermissions(MANAGE)
  deleteLesson(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteLesson(u.orgId, id);
  }

  // ── Quizzes ──
  @Post('courses/:id/quizzes')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'Quiz', getLabel: (r) => r?.title })
  createQuiz(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: QuizDto) {
    return this.svc.createQuiz(u.orgId, id, dto);
  }

  @Patch('quizzes/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Quiz', getLabel: (r) => r?.title })
  updateQuiz(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateQuizDto) {
    return this.svc.updateQuiz(u.orgId, id, dto);
  }

  @Delete('quizzes/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'DELETE', entity: 'Quiz', getLabel: (r) => r?.title })
  deleteQuiz(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteQuiz(u.orgId, id);
  }

  @Post('quizzes/:id/questions')
  @RequirePermissions(MANAGE)
  @ApiOperation({ summary: 'Replace all questions of a quiz' })
  @Audit({ action: 'UPDATE', entity: 'Quiz', getLabel: () => 'Questions', getEntityId: (_r, req) => req.params.id })
  syncQuestions(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: SyncQuestionsDto) {
    return this.svc.syncQuestions(u.orgId, id, dto);
  }

  @Post('quizzes/:id/draws')
  @RequirePermissions(MANAGE)
  @ApiOperation({ summary: 'Replace the question-bank draws of a quiz' })
  @Audit({ action: 'UPDATE', entity: 'Quiz', getLabel: () => 'Question bank draws', getEntityId: (_r, req) => req.params.id })
  setDraws(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: QuizDrawsDto) {
    return this.svc.setDraws(u.orgId, id, dto);
  }

  // ── Question banks ──
  @Get('question-banks')
  @RequireAnyPermission(VIEW, MANAGE)
  listBanks(@CurrentUser() u: any) {
    return this.svc.listBanks(u.orgId);
  }

  @Get('question-banks/:id')
  @RequirePermissions(MANAGE)
  getBank(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.getBank(u.orgId, id);
  }

  @Post('question-banks')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'QuestionBank', getLabel: (r) => r?.name })
  createBank(@CurrentUser() u: any, @Body() dto: QuestionBankDto) {
    return this.svc.createBank(u.orgId, dto);
  }

  @Patch('question-banks/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'QuestionBank', getLabel: (r) => r?.name })
  updateBank(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateQuestionBankDto) {
    return this.svc.updateBank(u.orgId, id, dto);
  }

  @Delete('question-banks/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'DELETE', entity: 'QuestionBank', getLabel: (r) => r?.name })
  deleteBank(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteBank(u.orgId, id);
  }

  @Post('question-banks/:id/import')
  @RequirePermissions(MANAGE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  @ApiOperation({ summary: 'Add questions to a bank from a CSV/XLSX file (dryRun=true checks only; replace=true swaps out all questions)' })
  @Audit({
    action: 'UPDATE', entity: 'QuestionBank',
    getLabel: (r) => `${r?.name ?? 'Bank'}: imported ${r?.valid ?? 0} questions${r?.replace ? ' (replaced)' : ''}`,
    getEntityId: (_r, req) => req.params.id,
    skip: (r) => !r?.saved,
  })
  importBankQuestions(
    @CurrentUser() u: any,
    @Param('id', Id()) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('replace') replace?: string,
    @Body('dryRun') dryRun?: string,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a .csv or .xlsx file');
    if (!/\.(csv|xlsx|xls)$/i.test(file.originalname ?? '')) throw new BadRequestException('Upload a .csv or .xlsx file');
    return this.svc.importBankQuestions(u.orgId, id, file.buffer, { replace: replace === 'true', dryRun: dryRun === 'true' });
  }

  @Post('question-banks/:id/questions')
  @RequirePermissions(MANAGE)
  @ApiOperation({ summary: 'Replace all questions of a question bank' })
  @Audit({ action: 'UPDATE', entity: 'QuestionBank', getLabel: (r) => `${r?.name ?? 'Bank'}: questions`, getEntityId: (_r, req) => req.params.id })
  syncBankQuestions(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: SyncQuestionsDto) {
    return this.svc.syncBankQuestions(u.orgId, id, dto);
  }

  // ── Paths ──
  @Get('paths')
  @RequireAnyPermission(VIEW, MANAGE)
  listPaths(@CurrentUser() u: any) {
    return this.svc.listPaths(u.orgId);
  }

  @Post('paths')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'LearningPath', getLabel: (r) => r?.title })
  createPath(@CurrentUser() u: any, @Body() dto: PathDto) {
    return this.svc.createPath(u, dto);
  }

  @Patch('paths/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'LearningPath', getLabel: (r) => r?.title })
  updatePath(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdatePathDto) {
    return this.svc.updatePath(u.orgId, id, dto);
  }

  @Delete('paths/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'DELETE', entity: 'LearningPath', getLabel: (r) => r?.title })
  deletePath(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deletePath(u.orgId, id);
  }

  // ── Rules ──
  @Get('rules')
  @RequireAnyPermission(VIEW, MANAGE)
  listRules(@CurrentUser() u: any) {
    return this.svc.listRules(u.orgId);
  }

  @Post('rules')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'AssignmentRule', getLabel: (r) => r?.name ?? r?.targetType })
  createRule(@CurrentUser() u: any, @Body() dto: RuleDto) {
    return this.svc.createRule(u, dto);
  }

  @Patch('rules/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'AssignmentRule', getLabel: (r) => r?.name ?? r?.targetType })
  updateRule(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateRuleDto) {
    return this.svc.updateRule(u.orgId, id, dto);
  }

  @Delete('rules/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'DELETE', entity: 'AssignmentRule', getLabel: (r) => r?.name ?? r?.targetType })
  deleteRule(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.deleteRule(u.orgId, id);
  }

  @Post('sync')
  @RequirePermissions(MANAGE)
  @ApiOperation({ summary: 'Re-apply all assignment rules to all employees' })
  syncNow(@CurrentUser() u: any) {
    return this.svc.syncNow(u.orgId);
  }

  // ── Enrollments ──
  @Get('enrollments')
  @RequireAnyPermission(VIEW, MANAGE, REPORTS, GRADE)
  listEnrollments(@CurrentUser() u: any, @Query() f: EnrollmentFilterDto) {
    return this.svc.listEnrollments(u.orgId, f);
  }

  @Post('enrollments')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'CREATE', entity: 'Enrollment', getLabel: () => 'Manual enrollment', getEntityId: (_r, req) => req.body?.courseId })
  enroll(@CurrentUser() u: any, @Body() dto: ManualEnrollDto) {
    return this.svc.manualEnroll(u, dto);
  }

  @Get('enrollments/:id')
  @RequireAnyPermission(VIEW, MANAGE, REPORTS, GRADE)
  enrollmentDetail(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.enrollmentDetail(u.orgId, id);
  }

  @Patch('enrollments/:id')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Due date / mandatory' })
  updateEnrollment(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: UpdateEnrollmentDto) {
    return this.svc.updateEnrollment(u.orgId, id, dto);
  }

  @Post('enrollments/:id/revoke')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Revoked' })
  revoke(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.revokeEnrollment(u.orgId, id);
  }

  @Post('enrollments/:id/remind')
  @RequireAnyPermission(MANAGE, GRADE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Reminder sent' })
  remind(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.reminders.remindNow(u.orgId, id);
  }

  @Post('enrollments/:id/reinstate')
  @RequirePermissions(MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Reinstated' })
  reinstate(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.reinstateEnrollment(u, id);
  }

  @Post('enrollments/:id/quizzes/:quizId/unlock')
  @RequireAnyPermission(GRADE, MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Quiz unlocked' })
  unlockQuiz(@CurrentUser() u: any, @Param('id', Id()) id: string, @Param('quizId', Id()) quizId: string) {
    return this.svc.unlockQuiz(u, id, quizId);
  }

  @Post('enrollments/:id/quizzes/:quizId/reset-attempts')
  @RequireAnyPermission(GRADE, MANAGE)
  @Audit({ action: 'UPDATE', entity: 'Enrollment', getLabel: () => 'Quiz attempts reset' })
  resetAttempts(@CurrentUser() u: any, @Param('id', Id()) id: string, @Param('quizId', Id()) quizId: string) {
    return this.svc.resetAttempts(u.orgId, id, quizId);
  }

  // ── Proofs (Udemy / external certificates) ──
  @Get('proofs')
  @RequireAnyPermission(GRADE, MANAGE)
  listProofs(@CurrentUser() u: any, @Query('status') status?: string) {
    const allowed = ['PENDING_APPROVAL', 'COMPLETED', 'REJECTED'];
    return this.svc.listProofs(u.orgId, allowed.includes(status ?? '') ? status : 'PENDING_APPROVAL');
  }

  @Get('proofs/:id/file')
  @RequireAnyPermission(GRADE, MANAGE)
  async proofFile(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response) {
    const { buffer, key } = await this.svc.proofFile(u.orgId, id);
    const ext = path.extname(key).toLowerCase();
    const types: Record<string, string> = {
      '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    };
    res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="proof${ext.replace(/[^.a-z0-9]/g, '')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Post('proofs/:id/review')
  @RequireAnyPermission(GRADE, MANAGE)
  @Audit({ action: 'APPROVE', entity: 'LessonProgress', getLabel: (r) => (r?.approved ? 'Proof approved' : 'Proof rejected') })
  reviewProof(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: ReviewProofDto) {
    return this.svc.reviewProof(u, id, dto);
  }

  // ── Assignments ──
  @Get('assignments/submissions')
  @RequireAnyPermission(GRADE, MANAGE)
  listSubmissions(@CurrentUser() u: any, @Query('status') status?: string) {
    const allowed = ['SUBMITTED', 'PASSED', 'NEEDS_REVISION'] as const;
    return this.svc.listSubmissions(u.orgId, (allowed as readonly string[]).includes(status ?? '') ? (status as any) : 'SUBMITTED');
  }

  @Get('assignments/submissions/:id')
  @RequireAnyPermission(GRADE, MANAGE)
  getSubmission(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.getSubmission(u.orgId, id);
  }

  @Get('assignments/submissions/:id/file')
  @RequireAnyPermission(GRADE, MANAGE)
  async submissionFile(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response) {
    const { buffer, key, fileName } = await this.svc.submissionFile(u.orgId, id);
    sendAssignmentFile(res, buffer, key, fileName);
  }

  @Post('assignments/submissions/:id/grade')
  @RequireAnyPermission(GRADE, MANAGE)
  @Audit({ action: 'APPROVE', entity: 'AssignmentSubmission', getLabel: (r) => (r?.passed ? 'Assignment passed' : 'Assignment sent back') })
  gradeSubmission(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: GradeSubmissionDto) {
    return this.svc.gradeSubmission(u, id, dto);
  }

  // ── Reports ──
  @Get('reports/summary')
  @RequireAnyPermission(REPORTS, MANAGE)
  summary(@CurrentUser() u: any) {
    return this.svc.reportSummary(u.orgId);
  }

  @Get('reports/employees')
  @RequireAnyPermission(REPORTS, MANAGE)
  byEmployee(@CurrentUser() u: any, @Query('departmentId') departmentId?: string, @Query('search') search?: string) {
    return this.svc.reportByEmployee(u.orgId, departmentId || undefined, search || undefined);
  }

  @Get('activity')
  @RequireAnyPermission(REPORTS, GRADE, MANAGE)
  @ApiOperation({ summary: 'Activity log: enrolments, lesson opens/completions, quiz attempts, hand-ins, grading, certificates (newest first; page with ?before=<nextBefore>)' })
  activityLog(@CurrentUser() u: any, @Query() f: ActivityFilterDto) {
    return this.activity.list(u.orgId, {
      ...f,
      search: f.search?.trim() || undefined,
      from: f.from ? new Date(f.from) : undefined,
      before: f.before ? new Date(f.before) : undefined,
    });
  }
}
