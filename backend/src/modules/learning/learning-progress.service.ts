import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { effectiveStatus } from './learning.utils';
import { LearningCertificatesService } from './learning-certificates.service';

type Db = PrismaService | Prisma.TransactionClient;

export interface LessonState {
  id: string;
  moduleId: string;
  title: string;
  type: string;
  completionRule: string;
  durationSec: number | null;
  status: string;
  locked: boolean;
  lastPositionSec: number;
  watchedPct: number;
  reviewNote: string | null;
}

export interface QuizState {
  id: string;
  lessonId: string | null;
  title: string;
  passMark: number;
  timeLimitSec: number | null;
  maxAttempts: number | null;
  required: boolean;
  unlockMode: string;
  questionCount: number;
  attemptsUsed: number;
  bestScorePct: number | null;
  passed: boolean;
  locked: boolean;
  lockReason: string | null;
  inProgressAttemptId: string | null;
}

/**
 * Course structure, unlock rules and enrollment progress.
 *
 * Order: modules by sortOrder, lessons by sortOrder inside each module.
 * Sequential course: a lesson unlocks when every earlier lesson is complete and
 * every *required* quiz attached to an earlier lesson is passed.
 * Quiz (AUTO_AFTER_PREREQS): lesson quiz unlocks when its lesson is complete;
 * a course-level quiz unlocks when all lessons are complete. MANUAL quizzes need
 * a QuizUnlock row from a trainer.
 * Progress = (completed lessons + passed required quizzes) / (lessons + required quizzes).
 */
@Injectable()
export class LearningProgressService {
  constructor(
    private prisma: PrismaService,
    private certificates: LearningCertificatesService,
  ) {}

  async loadCourseTree(db: Db, orgId: string, courseId: string) {
    const course = await db.course.findFirst({
      where: { id: courseId, orgId },
      include: {
        modules: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: { lessons: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
        },
        quizzes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: { _count: { select: { questions: true } }, draws: { select: { count: true } } },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  /** Full learner-facing state of one enrollment. */
  async buildState(db: Db, enrollmentId: string) {
    const enrollment = await db.enrollment.findUnique({ where: { id: enrollmentId } });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    const course = await this.loadCourseTree(db, enrollment.orgId, enrollment.courseId);

    const [progress, attempts, unlocks] = await Promise.all([
      db.lessonProgress.findMany({ where: { enrollmentId } }),
      db.quizAttempt.findMany({
        where: { enrollmentId },
        select: { id: true, quizId: true, status: true, scorePct: true, passed: true, expiresAt: true },
      }),
      db.quizUnlock.findMany({ where: { enrollmentId }, select: { quizId: true } }),
    ]);
    const progressByLesson = new Map(progress.map((p) => [p.lessonId, p]));
    const unlocked = new Set(unlocks.map((u) => u.quizId));
    const now = new Date();

    const quizInfo = new Map<string, { passed: boolean; used: number; best: number | null; open: string | null }>();
    for (const q of course.quizzes) quizInfo.set(q.id, { passed: false, used: 0, best: null, open: null });
    for (const a of attempts) {
      const info = quizInfo.get(a.quizId);
      if (!info) continue;
      if (a.status === 'SUBMITTED') {
        info.used++;
        if (a.passed) info.passed = true;
        if (a.scorePct != null) info.best = Math.max(info.best ?? 0, a.scorePct);
      } else {
        info.used++;
        info.open = a.id;
      }
    }

    const orderedLessons = course.modules.flatMap((m) => m.lessons);
    const quizzesByLesson = new Map<string, typeof course.quizzes>();
    for (const q of course.quizzes) {
      if (!q.lessonId) continue;
      quizzesByLesson.set(q.lessonId, [...(quizzesByLesson.get(q.lessonId) ?? []), q]);
    }

    const lessonStates: LessonState[] = [];
    let prereqsMet = true; // for sequential mode
    for (const l of orderedLessons) {
      const p = progressByLesson.get(l.id);
      const status = p?.status ?? 'NOT_STARTED';
      const locked = course.sequential && !prereqsMet;
      let watchedPct = 0;
      if (p && l.durationSec) {
        const segs = (p.watchedSegments as number[][]) ?? [];
        const covered = segs.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, l.durationSec!) - Math.min(a, l.durationSec!)), 0);
        watchedPct = Math.min(100, Math.round((covered / l.durationSec) * 100));
      }
      lessonStates.push({
        id: l.id,
        moduleId: l.moduleId,
        title: l.title,
        type: l.type,
        completionRule: l.completionRule,
        durationSec: l.durationSec,
        status,
        locked,
        lastPositionSec: p?.lastPositionSec ?? 0,
        watchedPct,
        reviewNote: p?.reviewNote ?? null,
      });
      const lessonDone = status === 'COMPLETED';
      const quizzesDone = (quizzesByLesson.get(l.id) ?? []).every((q) => !q.required || quizInfo.get(q.id)!.passed);
      if (!lessonDone || !quizzesDone) prereqsMet = false;
    }

    const lessonById = new Map(lessonStates.map((l) => [l.id, l]));
    const allLessonsDone = lessonStates.every((l) => l.status === 'COMPLETED');

    const quizStates: QuizState[] = course.quizzes.map((q) => {
      const info = quizInfo.get(q.id)!;
      let locked = false;
      let lockReason: string | null = null;
      if (q.unlockMode === 'MANUAL' && !unlocked.has(q.id)) {
        locked = true;
        lockReason = 'Your trainer will unlock this quiz';
      } else if (q.unlockMode === 'AUTO_AFTER_PREREQS') {
        if (q.lessonId) {
          const ls = lessonById.get(q.lessonId);
          if (!ls || ls.locked || ls.status !== 'COMPLETED') {
            locked = true;
            lockReason = 'Complete the lesson first';
          }
        } else if (!allLessonsDone) {
          locked = true;
          lockReason = 'Complete all lessons first';
        }
      }
      return {
        id: q.id,
        lessonId: q.lessonId,
        title: q.title,
        passMark: q.passMark,
        timeLimitSec: q.timeLimitSec,
        maxAttempts: q.maxAttempts,
        required: q.required,
        unlockMode: q.unlockMode,
        questionCount: q._count.questions + q.draws.reduce((n, d) => n + d.count, 0),
        isExam: q.isExam,
        attemptsUsed: info.used,
        bestScorePct: info.best,
        passed: info.passed,
        locked,
        lockReason,
        inProgressAttemptId: info.open,
      };
    });

    const requiredQuizzes = quizStates.filter((q) => q.required);
    const total = lessonStates.length + requiredQuizzes.length;
    const done = lessonStates.filter((l) => l.status === 'COMPLETED').length + requiredQuizzes.filter((q) => q.passed).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    return {
      enrollment: { ...enrollment, effectiveStatus: effectiveStatus(enrollment, now) },
      course,
      lessons: lessonStates,
      quizzes: quizStates,
      totals: { total, done, pct },
    };
  }

  /** Recalculate progressPct / status / timestamps of one enrollment. */
  async recompute(db: Db, enrollmentId: string) {
    const state = await this.buildState(db, enrollmentId);
    const e = state.enrollment;
    if (e.status === 'REVOKED') return state;

    const { total, done, pct } = state.totals;
    const anyActivity =
      done > 0 ||
      state.lessons.some((l) => l.status !== 'NOT_STARTED') ||
      state.quizzes.some((q) => q.attemptsUsed > 0);
    const complete = total > 0 && done === total;

    const data: Prisma.EnrollmentUpdateInput = { progressPct: pct };
    if (complete) {
      data.status = 'COMPLETED';
      if (!e.completedAt) data.completedAt = new Date();
    } else if (e.status !== 'COMPLETED') {
      // A completed course stays completed when HR later adds content.
      data.status = anyActivity ? 'IN_PROGRESS' : 'NOT_STARTED';
    }
    if (anyActivity && !e.startedAt) data.startedAt = new Date();

    await db.enrollment.update({ where: { id: enrollmentId }, data });
    // Certificate as soon as the course is complete (same transaction as the completion).
    if (complete) await this.certificates.issueIfDue(db, enrollmentId);
    return state;
  }

  /** After course content changes, refresh every live enrollment's percentage. */
  async recomputeCourse(orgId: string, courseId: string) {
    const ids = await this.prisma.enrollment.findMany({
      where: { orgId, courseId, status: { not: 'REVOKED' } },
      select: { id: true },
    });
    for (const { id } of ids) await this.recompute(this.prisma, id);
  }
}
