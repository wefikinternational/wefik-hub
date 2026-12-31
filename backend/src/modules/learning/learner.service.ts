import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { LearningProgressService } from './learning-progress.service';
import { AssignmentSubmitDto, ProofLinkDto, SaveAnswersDto, VideoProgressDto } from './dto/learning.dto';
import {
  NO_LMS_STATUSES,
  coveredSeconds,
  effectiveStatus,
  mergeSegments,
  safeHttpUrl,
  bestScoreAverages,
  learningWeek,
  buildAttemptQuestions,
  SnapQuestion, watchedFromStart, watchedInFull } from './learning.utils';

/** Seconds of slack after a timed quiz expires (network latency). */
const SUBMIT_GRACE_SEC = 30;

type Learner = { orgId: string; employeeId: string; userId: string };

@Injectable()
export class LearnerService {
  constructor(
    private prisma: PrismaService,
    private progress: LearningProgressService,
    private storage: StorageService,
  ) {}

  /** LMS access: an active user linked to an employee who has not exited. */
  async learner(user: any): Promise<Learner> {
    if (!user?.employeeId || !user.orgId) {
      throw new ForbiddenException('Learning is available to employees only');
    }
    const emp = await this.prisma.employee.findFirst({
      where: { id: user.employeeId, orgId: user.orgId },
      select: { status: true },
    });
    if (!emp || NO_LMS_STATUSES.includes(emp.status)) {
      throw new ForbiddenException('Your learning access has ended');
    }
    return { orgId: user.orgId, employeeId: user.employeeId, userId: user.id };
  }

  async me(user: any) {
    const l = await this.learner(user);
    const emp = await this.prisma.employee.findUnique({
      where: { id: l.employeeId },
      select: {
        id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true,
        department: { select: { name: true } }, designation: { select: { name: true } },
        org: { select: { name: true, logoUrl: true } },
      },
    });
    return emp;
  }

  async dashboard(user: any) {
    const l = await this.learner(user);
    const now = new Date();
    const rows = await this.prisma.enrollment.findMany({
      where: { employeeId: l.employeeId, orgId: l.orgId, status: { not: 'REVOKED' }, course: { status: { not: 'DRAFT' } } },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      include: {
        course: {
          select: {
            id: true, title: true, description: true, thumbnailUrl: true, category: true,
            estimatedMinutes: true, status: true, librarySlug: true, _count: { select: { lessons: true, quizzes: true } },
          },
        },
      },
    });
    const courses = rows
      // Archived courses stay visible only once finished (as history).
      .filter((r) => r.course.status === 'PUBLISHED' || r.status === 'COMPLETED')
      .map((r) => ({
        enrollmentId: r.id,
        status: effectiveStatus(r, now),
        progressPct: r.progressPct,
        mandatory: r.mandatory,
        dueAt: r.dueAt,
        startedAt: r.startedAt,
        completedAt: r.completedAt,
        course: r.course,
      }));
    const scoresRows = await this.prisma.quizAttempt.groupBy({
      by: ['employeeId', 'quizId'],
      where: { employeeId: l.employeeId, orgId: l.orgId, status: 'SUBMITTED' },
      _max: { scorePct: true },
    });
    const scores = bestScoreAverages(scoresRows);
    const n = (s: string) => courses.filter((c) => c.status === s).length;
    // Enough history for the run of learning days; completions only, not every click.
    const done = await this.prisma.lessonProgress.findMany({
      where: { orgId: l.orgId, enrollment: { employeeId: l.employeeId }, completedAt: { gte: new Date(now.getTime() - 100 * 86_400_000) } },
      select: { completedAt: true },
    });
    return {
      week: learningWeek(done.map((d) => d.completedAt!), now),
      stats: {
        assigned: courses.length,
        notStarted: n('NOT_STARTED'),
        inProgress: n('IN_PROGRESS'),
        completed: n('COMPLETED'),
        overdue: n('OVERDUE'),
        overallPct: courses.length ? Math.round(courses.reduce((s, c) => s + c.progressPct, 0) / courses.length) : 0,
        avgScore: scores.overall,
      },
      courses,
    };
  }

  async course(user: any, courseId: string) {
    const l = await this.learner(user);
    const enrollment = await this.mustEnrollment(l, courseId);
    const state = await this.progress.buildState(this.prisma, enrollment.id);
    return {
      enrollment: {
        id: enrollment.id,
        status: state.enrollment.effectiveStatus,
        progressPct: state.totals.pct,
        dueAt: enrollment.dueAt,
        mandatory: enrollment.mandatory,
        completedAt: enrollment.completedAt,
      },
      course: {
        id: state.course.id,
        title: state.course.title,
        description: state.course.description,
        thumbnailUrl: state.course.thumbnailUrl,
        librarySlug: state.course.librarySlug,
        category: state.course.category,
        estimatedMinutes: state.course.estimatedMinutes,
        sequential: state.course.sequential,
        modules: state.course.modules.map((m) => ({ id: m.id, title: m.title })),
      },
      lessons: state.lessons,
      quizzes: state.quizzes,
      totals: state.totals,
    };
  }

  async lesson(user: any, lessonId: string) {
    const { l, lesson, enrollment } = await this.lessonContext(user, lessonId);
    const state = await this.progress.buildState(this.prisma, enrollment.id);
    const ls = state.lessons.find((x) => x.id === lessonId)!;
    if (ls.locked) throw new ForbiddenException('Finish the earlier lessons first');
    const p = await this.prisma.lessonProgress.findUnique({
      where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
    });
    return {
      lesson: {
        id: lesson.id, courseId: lesson.courseId, moduleId: lesson.moduleId, title: lesson.title, type: lesson.type,
        url: lesson.url, providerId: lesson.providerId, content: lesson.content, durationSec: lesson.durationSec,
        completionRule: lesson.completionRule, credit: lesson.credit, maxScore: lesson.maxScore, passScore: lesson.passScore,
      },
      progress: {
        status: p?.status ?? 'NOT_STARTED',
        lastPositionSec: p?.lastPositionSec ?? 0,
        watchedPct: ls.watchedPct,
        watchedToSec: watchedFromStart((p?.watchedSegments as number[][]) ?? []),
        proofUrl: p?.proofUrl ?? null,
        hasProofFile: !!p?.proofFileKey,
        proofNote: p?.proofNote ?? null,
        reviewNote: p?.reviewNote ?? null,
      },
      quizzes: state.quizzes.filter((q) => q.lessonId === lessonId),
      submissions:
        lesson.type === 'ASSIGNMENT'
          ? await this.prisma.assignmentSubmission.findMany({
              where: { enrollmentId: enrollment.id, lessonId },
              orderBy: { attempt: 'desc' },
              select: {
                id: true, attempt: true, text: true, url: true, fileName: true, status: true,
                score: true, feedback: true, gradedAt: true, createdAt: true,
              },
            })
          : [],
      learner: { employeeId: l.employeeId },
      note: (await this.prisma.lessonNote.findUnique({ where: { employeeId_lessonId: { employeeId: l.employeeId, lessonId } }, select: { text: true } }))?.text ?? '',
    };
  }

  /** The learner's own notes, newest first. Nobody else can read them. */
  async notes(user: any) {
    const l = await this.learner(user);
    const rows = await this.prisma.lessonNote.findMany({
      where: { employeeId: l.employeeId, orgId: l.orgId },
      orderBy: { updatedAt: 'desc' },
      select: { text: true, updatedAt: true, lesson: { select: { id: true, title: true, course: { select: { id: true, title: true } } } } },
    });
    return rows;
  }

  /** Saves the note of a lesson; an empty note is removed. Kept apart from the progress row, whose time stamp limits video progress. */
  async saveNote(user: any, lessonId: string, text: string) {
    const { l } = await this.lessonContext(user, lessonId, true);
    const where = { employeeId_lessonId: { employeeId: l.employeeId, lessonId } };
    if (!text.trim()) {
      await this.prisma.lessonNote.deleteMany({ where: { employeeId: l.employeeId, lessonId } });
      return { saved: true };
    }
    await this.prisma.lessonNote.upsert({ where, create: { orgId: l.orgId, employeeId: l.employeeId, lessonId, text }, update: { text } });
    return { saved: true };
  }

  /** Learner opened the lesson. Completes OPENED lessons. */
  async open(user: any, lessonId: string) {
    const { lesson, enrollment } = await this.lessonContext(user, lessonId, true);
    const p = await this.upsertProgress(enrollment, lesson.id);
    const data: any = {};
    if (!p.openedAt) data.openedAt = new Date();
    if (p.status === 'NOT_STARTED') data.status = 'IN_PROGRESS';
    if (lesson.completionRule === 'OPENED' && p.status !== 'COMPLETED') {
      data.status = 'COMPLETED';
      data.completedAt = new Date();
    }
    if (Object.keys(data).length) await this.prisma.lessonProgress.update({ where: { id: p.id }, data });
    return this.afterChange(enrollment.id, lessonId);
  }

  async acknowledge(user: any, lessonId: string) {
    const { lesson, enrollment } = await this.lessonContext(user, lessonId, true);
    if (!['ACKNOWLEDGED', 'OPENED'].includes(lesson.completionRule)) {
      throw new BadRequestException('This lesson is completed another way');
    }
    const p = await this.upsertProgress(enrollment, lesson.id);
    if (p.status !== 'COMPLETED') {
      await this.prisma.lessonProgress.update({
        where: { id: p.id },
        data: { status: 'COMPLETED', completedAt: new Date(), openedAt: p.openedAt ?? new Date() },
      });
    }
    return this.afterChange(enrollment.id, lessonId);
  }

  /**
   * YouTube heartbeat. The client reports ranges it actually played; seeking
   * does not add coverage, so jumping to the end does not complete the lesson.
   */
  async videoProgress(user: any, lessonId: string, dto: VideoProgressDto) {
    const { lesson, enrollment } = await this.lessonContext(user, lessonId, true);
    if (lesson.type !== 'YOUTUBE') throw new BadRequestException('Not a video lesson');

    let duration = lesson.durationSec ?? 0;
    if (!duration && dto.durationSec && dto.durationSec > 0) {
      // Learn the duration from the first player that reports it.
      duration = Math.round(dto.durationSec);
      await this.prisma.lesson.update({ where: { id: lesson.id }, data: { durationSec: duration } });
    }

    const p = await this.upsertProgress(enrollment, lesson.id);
    // Each heartbeat may only claim a range no longer than wall-clock time allows (normal speed, +5 s slack).
    const sinceLast = (Date.now() - p.updatedAt.getTime()) / 1000;
    const budget = Math.max(0, sinceLast) * 1.1 + 5;
    let claimed = 0;
    const incoming: number[][] = [];
    for (const seg of dto.segments ?? []) {
      if (!Array.isArray(seg) || seg.length !== 2) continue;
      const [s, e] = seg.map(Number);
      if (!isFinite(s) || !isFinite(e) || e <= s) continue;
      const len = Math.min(e - s, Math.max(0, budget - claimed));
      if (len <= 0) break;
      incoming.push([s, s + len]);
      claimed += len;
    }

    const merged = mergeSegments((p.watchedSegments as number[][]) ?? [], incoming);
    const pct = duration ? coveredSeconds(merged, duration) / duration : 0;
    const data: any = {
      watchedSegments: merged,
      lastPositionSec: Math.max(0, Math.floor(dto.positionSec ?? p.lastPositionSec)),
      openedAt: p.openedAt ?? new Date(),
    };
    if (p.status === 'NOT_STARTED') data.status = 'IN_PROGRESS';
    if (lesson.completionRule === 'VIDEO_WATCHED_90' && watchedInFull(merged, duration) && p.status !== 'COMPLETED') {
      data.status = 'COMPLETED';
      data.completedAt = new Date();
    }
    await this.prisma.lessonProgress.update({ where: { id: p.id }, data });
    const out = await this.afterChange(enrollment.id, lessonId);
    return { ...out, watchedPct: Math.min(100, Math.floor(pct * 100)), watchedToSec: watchedFromStart(merged) };
  }

  async submitProof(user: any, lessonId: string, dto: ProofLinkDto, file?: Express.Multer.File) {
    const { l, lesson, enrollment } = await this.lessonContext(user, lessonId, true);
    if (lesson.completionRule !== 'SELF_REPORT_WITH_PROOF') throw new BadRequestException('This lesson does not take proof');
    const url = dto.url ? safeHttpUrl(dto.url) : null;
    if (dto.url && !url) throw new BadRequestException('Enter a valid http(s) link');
    if (!file && !url) throw new BadRequestException('Upload a certificate or paste a link');

    const p = await this.upsertProgress(enrollment, lesson.id);
    if (p.status === 'COMPLETED') throw new BadRequestException('Already approved');

    let key: string | null = p.proofFileKey;
    if (file) {
      const stored = await this.storage.upload({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        folder: `orgs/${l.orgId}/learning/proofs/${enrollment.id}`,
      });
      if (p.proofFileKey) await this.storage.delete(p.proofFileKey).catch(() => {});
      key = stored.key;
    }
    await this.prisma.lessonProgress.update({
      where: { id: p.id },
      data: {
        status: 'PENDING_APPROVAL',
        proofFileKey: key,
        proofUrl: url ?? p.proofUrl,
        proofNote: dto.note ?? null,
        openedAt: p.openedAt ?? new Date(),
        reviewNote: null,
        reviewedAt: null,
        approvedById: null,
      },
    });
    return this.afterChange(enrollment.id, lessonId);
  }

  /**
   * Assignment hand-in. A not-yet-graded attempt is replaced in place (its old file removed);
   * after "needs changes" a new attempt is created, so the trainer sees the whole history.
   */
  async submitAssignment(user: any, lessonId: string, dto: AssignmentSubmitDto, file?: Express.Multer.File) {
    const { l, lesson, enrollment } = await this.lessonContext(user, lessonId, true);
    if (lesson.type !== 'ASSIGNMENT') throw new BadRequestException('This lesson is not an assignment');
    const text = dto.text?.trim() || null;
    const url = dto.url?.trim() ? safeHttpUrl(dto.url.trim()) : null;
    if (dto.url?.trim() && !url) throw new BadRequestException('Enter a valid http(s) link');
    const nothing = new BadRequestException('Write an answer, add a link or upload a file');

    const p = await this.upsertProgress(enrollment, lesson.id);
    if (p.status === 'COMPLETED') throw new BadRequestException('This assignment has already passed');

    const stored = file
      ? await this.storage.upload({
          buffer: file.buffer,
          originalName: file.originalname,
          mimeType: file.mimetype,
          folder: `orgs/${l.orgId}/learning/assignments/${enrollment.id}`,
        })
      : null;
    const fileName = file ? String(file.originalname ?? '').replace(/[\r\n"]/g, '').slice(0, 200) : null;

    let replacedKey: string | null = null;
    let submission: { id: string; attempt: number };
    try {
      submission = await this.prisma.$transaction(async (tx) => {
        const last = await tx.assignmentSubmission.findFirst({
          where: { enrollmentId: enrollment.id, lessonId },
          orderBy: { attempt: 'desc' },
        });
        if (last?.status === 'PASSED') throw new BadRequestException('This assignment has already passed');
        // An ungraded attempt keeps its file when no new one is sent.
        const keptFile = last?.status === 'SUBMITTED' && !stored ? last.fileKey : null;
        if (!text && !url && !stored && !keptFile) throw nothing;
        const fields = { text, url, ...(stored ? { fileKey: stored.key, fileName } : {}) };
        let out;
        if (last?.status === 'SUBMITTED') {
          // Only replace it while it is still ungraded (a trainer may be grading it right now).
          const { count } = await tx.assignmentSubmission.updateMany({
            where: { id: last.id, status: 'SUBMITTED' },
            data: { ...fields, ...(stored ? {} : { fileKey: last.fileKey, fileName: last.fileName }) },
          });
          if (count !== 1) throw new BadRequestException('Your trainer has just graded this attempt. Reload the page.');
          if (stored && last.fileKey) replacedKey = last.fileKey;
          out = { id: last.id, attempt: last.attempt };
        } else {
          out = await tx.assignmentSubmission.create({
            data: { orgId: l.orgId, enrollmentId: enrollment.id, lessonId, attempt: (last?.attempt ?? 0) + 1, ...fields },
            select: { id: true, attempt: true },
          });
        }
        await tx.lessonProgress.update({
          where: { id: p.id },
          data: { status: 'PENDING_APPROVAL', openedAt: p.openedAt ?? new Date(), reviewNote: null, reviewedAt: null, approvedById: null },
        });
        return out;
      });
    } catch (e) {
      if (stored) await this.storage.delete(stored.key).catch(() => {});
      throw e;
    }
    if (replacedKey) await this.storage.delete(replacedKey).catch(() => {});
    const out = await this.afterChange(enrollment.id, lessonId);
    return { ...out, submissionId: submission.id, attempt: submission.attempt };
  }

  /** The learner's own uploaded file. */
  async submissionFile(user: any, submissionId: string) {
    const l = await this.learner(user);
    const s = await this.prisma.assignmentSubmission.findFirst({
      where: { id: submissionId, orgId: l.orgId, enrollment: { employeeId: l.employeeId } },
    });
    if (!s?.fileKey || !s.fileKey.startsWith(`orgs/${l.orgId}/learning/`)) throw new NotFoundException('No file uploaded');
    return { buffer: await this.storage.getBuffer(s.fileKey), key: s.fileKey, fileName: s.fileName };
  }

  // ── Quizzes ──────────────────────────────────────────────────────────────

  async startAttempt(user: any, quizId: string) {
    const l = await this.learner(user);
    const quiz = await this.prisma.quiz.findFirst({
      where: { id: quizId, orgId: l.orgId },
      include: {
        questions: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        draws: { select: { count: true, bank: { select: { questions: true } } } },
      },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    const enrollment = await this.mustEnrollment(l, quiz.courseId);
    const state = await this.progress.buildState(this.prisma, enrollment.id);
    const qs = state.quizzes.find((q) => q.id === quizId)!;

    // Resume an open attempt if it has not expired.
    const open = await this.prisma.quizAttempt.findFirst({
      where: { quizId, enrollmentId: enrollment.id, status: 'IN_PROGRESS' },
    });
    if (open) {
      if (open.expiresAt && Date.now() > open.expiresAt.getTime() + SUBMIT_GRACE_SEC * 1000) {
        await this.grade(open.id); // auto-submit what was saved
      } else {
        return this.attemptView(open.id, l);
      }
    }

    if (qs.locked) throw new ForbiddenException(qs.lockReason ?? 'This quiz is locked');
    if (qs.passed) throw new BadRequestException('You have already passed this quiz');
    const { snapshot, questionOrder } = buildAttemptQuestions(
      quiz.questions,
      quiz.draws.map((d) => ({ count: d.count, questions: d.bank.questions })),
      quiz.shuffle || quiz.isExam,
    );
    if (!snapshot.length) throw new BadRequestException('This quiz has no questions yet');
    const used = await this.prisma.quizAttempt.count({ where: { quizId, enrollmentId: enrollment.id } });
    if (quiz.maxAttempts && used >= quiz.maxAttempts) {
      throw new ForbiddenException('No attempts left. Ask your trainer for another attempt.');
    }

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        orgId: l.orgId, quizId, enrollmentId: enrollment.id, employeeId: l.employeeId, attemptNo: used + 1,
        expiresAt: quiz.timeLimitSec ? new Date(Date.now() + quiz.timeLimitSec * 1000) : null,
        questionOrder,
        questionSnapshot: snapshot as any,
      },
    });
    await this.progress.recompute(this.prisma, enrollment.id);
    return this.attemptView(attempt.id, l);
  }

  async saveAnswers(user: any, attemptId: string, dto: SaveAnswersDto) {
    const l = await this.learner(user);
    const a = await this.mustAttempt(l, attemptId);
    if (a.status !== 'IN_PROGRESS') throw new BadRequestException('Attempt already submitted');
    if (a.expiresAt && Date.now() > a.expiresAt.getTime() + SUBMIT_GRACE_SEC * 1000) {
      throw new BadRequestException('Time is up');
    }
    await this.prisma.quizAttempt.update({ where: { id: a.id }, data: { answers: this.cleanAnswers(a, dto.answers) } });
    return { saved: true };
  }

  async submit(user: any, attemptId: string, dto: SaveAnswersDto) {
    const l = await this.learner(user);
    const a = await this.mustAttempt(l, attemptId);
    if (a.status !== 'IN_PROGRESS') return this.attemptView(a.id, l);
    const late = a.expiresAt && Date.now() > a.expiresAt.getTime() + SUBMIT_GRACE_SEC * 1000;
    if (!late && dto?.answers) {
      // Late submissions are graded on the last autosave only (server-side timer).
      await this.prisma.quizAttempt.update({ where: { id: a.id }, data: { answers: this.cleanAnswers(a, dto.answers) } });
    }
    await this.grade(a.id);
    return this.attemptView(a.id, l);
  }

  async attempt(user: any, attemptId: string) {
    const l = await this.learner(user);
    const a = await this.mustAttempt(l, attemptId);
    if (a.status === 'IN_PROGRESS' && a.expiresAt && Date.now() > a.expiresAt.getTime() + SUBMIT_GRACE_SEC * 1000) {
      await this.grade(a.id);
    }
    return this.attemptView(a.id, l);
  }

  /** Quiz intro: settings, unlock state and my past attempts (no questions). */
  async quizInfo(user: any, quizId: string) {
    const l = await this.learner(user);
    const quiz = await this.prisma.quiz.findFirst({
      where: { id: quizId, orgId: l.orgId },
      include: { course: { select: { id: true, title: true } }, lesson: { select: { id: true, title: true } } },
    });
    if (!quiz) throw new NotFoundException('Quiz not found');
    const enrollment = await this.mustEnrollment(l, quiz.courseId);
    const state = await this.progress.buildState(this.prisma, enrollment.id);
    const attempts = await this.prisma.quizAttempt.findMany({
      where: { quizId, enrollmentId: enrollment.id },
      orderBy: { attemptNo: 'desc' },
      select: { id: true, attemptNo: true, status: true, scorePct: true, passed: true, startedAt: true, submittedAt: true },
    });
    return {
      quiz: {
        id: quiz.id, title: quiz.title, description: quiz.description, course: quiz.course, lesson: quiz.lesson,
        isExam: quiz.isExam,
      },
      state: state.quizzes.find((q) => q.id === quizId),
      attempts,
    };
  }

  /** Exam deterrent: the learner left the page (tab switch, window blur). Counted, never blocking. */
  async focusLost(user: any, attemptId: string) {
    const l = await this.learner(user);
    const a = await this.mustAttempt(l, attemptId);
    // Only while the attempt is open; capped so a misbehaving client cannot grow it without bound.
    await this.prisma.quizAttempt.updateMany({
      where: { id: a.id, status: 'IN_PROGRESS', focusLost: { lt: 1000 } },
      data: { focusLost: { increment: 1 } },
    });
    const fresh = await this.prisma.quizAttempt.findUnique({ where: { id: a.id }, select: { focusLost: true } });
    return { focusLost: fresh?.focusLost ?? a.focusLost };
  }

  // ── internals ────────────────────────────────────────────────────────────

  private cleanAnswers(a: { questionOrder: any }, answers: Record<string, any>) {
    const allowed = new Set(((a.questionOrder as any[]) ?? []).map((q) => q.id));
    const out: Record<string, string[]> = {};
    for (const [qid, v] of Object.entries(answers ?? {})) {
      if (!allowed.has(qid)) continue;
      const arr = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? '').slice(0, 2000)).slice(0, 20);
      out[qid] = arr;
    }
    return out;
  }

  private async grade(attemptId: string) {
    const a = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      include: { quiz: { include: { questions: true } } },
    });
    if (!a || a.status !== 'IN_PROGRESS') return;
    const answers = (a.answers as Record<string, string[]>) ?? {};
    const inAttempt = new Set(((a.questionOrder as any[]) ?? []).map((q) => q.id));
    let score = 0, max = 0;
    for (const q of attemptQuestions(a)) {
      if (!inAttempt.has(q.id)) continue;
      max += q.points;
      if (isCorrect(q.type, q.correct, answers[q.id] ?? [])) score += q.points;
    }
    const pct = max ? Math.round((score / max) * 100) : 0;
    // Only the first transition IN_PROGRESS → SUBMITTED counts (double submit is a no-op).
    const res = await this.prisma.quizAttempt.updateMany({
      where: { id: a.id, status: 'IN_PROGRESS' },
      data: { status: 'SUBMITTED', submittedAt: new Date(), score, maxScore: max, scorePct: pct, passed: pct >= a.quiz.passMark },
    });
    if (res.count) await this.progress.recompute(this.prisma, a.enrollmentId);
  }

  private async attemptView(attemptId: string, l: Learner) {
    const a = await this.prisma.quizAttempt.findFirst({
      where: { id: attemptId, employeeId: l.employeeId, orgId: l.orgId },
      include: { quiz: { include: { questions: true } } },
    });
    if (!a) throw new NotFoundException('Attempt not found');
    const submitted = a.status === 'SUBMITTED';
    // Correct answers are shown only once they can no longer help a retake:
    // after passing, or when no attempts are left.
    const exam = a.quiz.isExam;
    let reveal = false;
    if (submitted && a.quiz.revealAnswers && !exam) {
      if (a.passed) reveal = true;
      else if (a.quiz.maxAttempts) {
        const used = await this.prisma.quizAttempt.count({ where: { quizId: a.quizId, enrollmentId: a.enrollmentId } });
        reveal = used >= a.quiz.maxAttempts;
      }
    }
    const byId = new Map(attemptQuestions(a).map((q) => [q.id, q]));
    const answers = (a.answers as Record<string, string[]>) ?? {};
    const questions = ((a.questionOrder as any[]) ?? [])
      .map((qo) => {
        const q = byId.get(qo.id);
        if (!q) return null;
        const opts = new Map(q.options.map((o) => [o.id, o]));
        const base: any = {
          id: q.id,
          type: q.type,
          text: q.text,
          points: q.points,
          options: (qo.options as string[]).map((id) => opts.get(id)).filter(Boolean),
          answer: answers[q.id] ?? [],
        };
        // Exams show only the total score, never which questions were right.
        if (submitted && !exam) {
          base.isCorrect = isCorrect(q.type, q.correct, answers[q.id] ?? []);
          if (reveal) {
            base.correct = q.correct;
            base.explanation = q.explanation;
          }
        }
        return base;
      })
      .filter(Boolean);
    return {
      id: a.id,
      quiz: {
        id: a.quiz.id, title: a.quiz.title, description: a.quiz.description, passMark: a.quiz.passMark,
        timeLimitSec: a.quiz.timeLimitSec, maxAttempts: a.quiz.maxAttempts, courseId: a.quiz.courseId,
        lessonId: a.quiz.lessonId, isExam: exam,
      },
      focusLost: a.focusLost,
      attemptNo: a.attemptNo,
      status: a.status,
      startedAt: a.startedAt,
      expiresAt: a.expiresAt,
      serverNow: new Date(),
      submittedAt: a.submittedAt,
      score: a.score,
      maxScore: a.maxScore,
      scorePct: a.scorePct,
      passed: a.passed,
      answersRevealed: reveal,
      questions,
    };
  }

  private async mustEnrollment(l: Learner, courseId: string) {
    const e = await this.prisma.enrollment.findFirst({
      where: { employeeId: l.employeeId, orgId: l.orgId, courseId, status: { not: 'REVOKED' } },
      include: { course: { select: { status: true } } },
    });
    if (!e) throw new NotFoundException('You are not enrolled in this course');
    if (e.course.status === 'DRAFT') throw new NotFoundException('You are not enrolled in this course');
    if (e.course.status === 'ARCHIVED' && e.status !== 'COMPLETED') throw new NotFoundException('This course has been archived');
    return e;
  }

  private async mustAttempt(l: Learner, attemptId: string) {
    const a = await this.prisma.quizAttempt.findFirst({ where: { id: attemptId, employeeId: l.employeeId, orgId: l.orgId } });
    if (!a) throw new NotFoundException('Attempt not found');
    // Revoked enrollment → no more writes.
    await this.prisma.enrollment.findFirstOrThrow({ where: { id: a.enrollmentId, status: { not: 'REVOKED' } } }).catch(() => {
      throw new ForbiddenException('You are no longer enrolled in this course');
    });
    return a;
  }

  private async lessonContext(user: any, lessonId: string, mustBeUnlocked = false) {
    const l = await this.learner(user);
    const lesson = await this.prisma.lesson.findFirst({ where: { id: lessonId, orgId: l.orgId } });
    if (!lesson) throw new NotFoundException('Lesson not found');
    const enrollment = await this.mustEnrollment(l, lesson.courseId);
    if (mustBeUnlocked) {
      const state = await this.progress.buildState(this.prisma, enrollment.id);
      if (state.lessons.find((x) => x.id === lessonId)?.locked) throw new ForbiddenException('Finish the earlier lessons first');
    }
    return { l, lesson, enrollment };
  }

  /** Find-or-create without touching updatedAt (the video budget is measured from it). */
  private async upsertProgress(enrollment: { id: string; orgId: string }, lessonId: string) {
    const where = { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } };
    const found = await this.prisma.lessonProgress.findUnique({ where });
    if (found) return found;
    try {
      return await this.prisma.lessonProgress.create({
        data: { orgId: enrollment.orgId, enrollmentId: enrollment.id, lessonId },
      });
    } catch {
      return this.prisma.lessonProgress.findUniqueOrThrow({ where });
    }
  }

  private async afterChange(enrollmentId: string, lessonId: string) {
    const state = await this.progress.recompute(this.prisma, enrollmentId);
    const fresh = await this.prisma.enrollment.findUnique({ where: { id: enrollmentId } });
    return {
      lessonStatus: (await this.prisma.lessonProgress.findUnique({
        where: { enrollmentId_lessonId: { enrollmentId, lessonId } },
        select: { status: true },
      }))?.status ?? 'NOT_STARTED',
      enrollmentStatus: fresh?.status,
      progressPct: fresh?.progressPct ?? state.totals.pct,
    };
  }
}

/** Questions of an attempt: its own copy, or (attempts made before copies existed) the quiz's current questions. */
function attemptQuestions(a: { questionSnapshot: any; quiz: { questions: any[] } }): SnapQuestion[] {
  if (Array.isArray(a.questionSnapshot)) return a.questionSnapshot as SnapQuestion[];
  return a.quiz.questions.map((q) => ({
    id: q.id, type: q.type, text: q.text, options: (q.options as any[]) ?? [], correct: (q.correct as string[]) ?? [],
    points: q.points, explanation: q.explanation ?? null,
  }));
}

function isCorrect(type: string, correct: string[], given: string[]) {
  if (type === 'SHORT') {
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const g = norm(given[0] ?? '');
    return !!g && correct.some((c) => norm(c) === g);
  }
  const a = [...new Set(correct)].sort();
  const b = [...new Set(given)].sort();
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
