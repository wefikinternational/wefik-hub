import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import * as path from 'path';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Audit, AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { LearnerService } from './learner.service';
import { LearningCertificatesService } from './learning-certificates.service';
import { NoApiKeyGuard } from './no-api-key.guard';
import { AssignmentSubmitDto, LessonNoteDto, ProofLinkDto, SaveAnswersDto, VideoProgressDto } from './dto/learning.dto';

const Id = () => new ParseUUIDPipe({ version: undefined });
const PROOF_TYPES = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
const ASSIGNMENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
};

/** Sends an uploaded assignment file. PDF and images open inline; everything else downloads. */
export function sendAssignmentFile(res: Response, buffer: Buffer, key: string, fileName?: string | null) {
  const ext = path.extname(key).toLowerCase();
  const inline = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext);
  const base = (fileName || `submission${ext}`).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
  res.setHeader('Content-Type', ASSIGNMENT_TYPES[ext] ?? 'application/octet-stream');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${base}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
}

export function sendPdf(res: Response, buffer: Buffer, fileName: string) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName.replace(/[^a-zA-Z0-9._-]/g, '')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Length', buffer.length);
  res.send(buffer);
}

/**
 * Learner side (lms.wefik.in). Any signed-in employee; access is checked per call
 * (active user, employee not exited) and every query is scoped to their own enrollments.
 */
@ApiTags('learning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, NoApiKeyGuard)
@UseInterceptors(AuditInterceptor)
@Controller('learning/me')
export class LearnerController {
  constructor(
    private readonly svc: LearnerService,
    private readonly certificates: LearningCertificatesService,
  ) {}

  // ── Certificates (own only) ──
  @Get('certificates')
  async myCertificates(@CurrentUser() u: any) {
    const l = await this.svc.learner(u);
    return this.certificates.listForEmployee(l.orgId, l.employeeId);
  }

  @Get('certificates/:id/pdf')
  async myCertificatePdf(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response) {
    const l = await this.svc.learner(u);
    const c = await this.certificates.mustGet(l.orgId, id, l.employeeId);
    this.certificates.assertNotRevoked(c);
    const file = await this.certificates.pdf(c);
    sendPdf(res, file.buffer, file.name);
  }

  @Get()
  me(@CurrentUser() u: any) {
    return this.svc.me(u);
  }

  @Get('dashboard')
  dashboard(@CurrentUser() u: any) {
    return this.svc.dashboard(u);
  }

  @Get('courses/:courseId')
  course(@CurrentUser() u: any, @Param('courseId', Id()) courseId: string) {
    return this.svc.course(u, courseId);
  }

  @Get('lessons/:id')
  lesson(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.lesson(u, id);
  }

  @Get('notes')
  notes(@CurrentUser() u: any) {
    return this.svc.notes(u);
  }

  @Put('lessons/:id/note')
  saveNote(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: LessonNoteDto) {
    return this.svc.saveNote(u, id, dto.text);
  }

  @Post('lessons/:id/open')
  open(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.open(u, id);
  }

  @Post('lessons/:id/acknowledge')
  acknowledge(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.acknowledge(u, id);
  }

  @Post('lessons/:id/video-progress')
  videoProgress(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: VideoProgressDto) {
    return this.svc.videoProgress(u, id, dto);
  }

  @Post('lessons/:id/proof')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname ?? '').toLowerCase();
        if (!PROOF_TYPES.includes(ext)) return cb(new BadRequestException('Upload a PDF, PNG, JPG or WEBP file'), false);
        cb(null, true);
      },
    }),
  )
  @Audit({ action: 'UPLOAD', entity: 'LessonProgress', getLabel: () => 'Learning proof submitted', getEntityId: (_r, req) => req.params.id })
  proof(
    @CurrentUser() u: any,
    @Param('id', Id()) id: string,
    @Body() dto: ProofLinkDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.svc.submitProof(u, id, dto, file);
  }

  /** Assignment: text and/or link and/or one file. Resubmitting replaces a not-yet-graded attempt. */
  @Post('lessons/:id/submission')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname ?? '').toLowerCase();
        if (!ASSIGNMENT_TYPES[ext]) {
          return cb(new BadRequestException('Upload a PDF, image, Word, Excel, PowerPoint, ZIP or text file'), false);
        }
        cb(null, true);
      },
    }),
  )
  @Audit({ action: 'UPLOAD', entity: 'AssignmentSubmission', getLabel: () => 'Assignment submitted', getEntityId: (r) => r?.submissionId })
  submitAssignment(
    @CurrentUser() u: any,
    @Param('id', Id()) id: string,
    @Body() dto: AssignmentSubmitDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.svc.submitAssignment(u, id, dto, file);
  }

  @Get('submissions/:id/file')
  async submissionFile(@CurrentUser() u: any, @Param('id', Id()) id: string, @Res() res: Response) {
    const { buffer, key, fileName } = await this.svc.submissionFile(u, id);
    sendAssignmentFile(res, buffer, key, fileName);
  }

  @Get('quizzes/:id')
  quiz(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.quizInfo(u, id);
  }

  @Post('quizzes/:id/attempts')
  start(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.startAttempt(u, id);
  }

  @Get('attempts/:id')
  attempt(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.attempt(u, id);
  }

  @Post('attempts/:id/answers')
  save(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: SaveAnswersDto) {
    return this.svc.saveAnswers(u, id, dto);
  }

  @Post('attempts/:id/focus-lost')
  focusLost(@CurrentUser() u: any, @Param('id', Id()) id: string) {
    return this.svc.focusLost(u, id);
  }

  @Post('attempts/:id/submit')
  submit(@CurrentUser() u: any, @Param('id', Id()) id: string, @Body() dto: SaveAnswersDto) {
    return this.svc.submit(u, id, dto);
  }
}
