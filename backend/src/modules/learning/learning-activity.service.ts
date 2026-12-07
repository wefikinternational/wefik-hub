import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Learning activity log for HR: who enrolled, opened, finished, submitted or was graded on what, and when.
 * Built from the timestamps the learning tables already keep (no separate event table), so it covers
 * everything since phase 1. It shows the latest time of each step: opening a lesson twice is one "opened"
 * entry at the first open, and an ungraded assignment replaced in place keeps its first hand-in time.
 */
export type ActivityType =
  | 'ENROLLED' | 'COURSE_STARTED' | 'COURSE_COMPLETED' | 'ENROLLMENT_REVOKED'
  | 'LESSON_OPENED' | 'LESSON_COMPLETED' | 'PROOF_SUBMITTED' | 'PROOF_REVIEWED'
  | 'QUIZ_STARTED' | 'QUIZ_SUBMITTED'
  | 'ASSIGNMENT_SUBMITTED' | 'ASSIGNMENT_GRADED'
  | 'CERTIFICATE_ISSUED' | 'CERTIFICATE_REVOKED';

export type ActivityEvent = {
  at: Date;
  type: ActivityType;
  employee: { id: string; name: string; code: string | null };
  course: { id: string; title: string };
  item: string | null;
  detail: string | null;
  enrollmentId: string;
};

export type ActivityFilter = {
  employeeId?: string;
  courseId?: string;
  enrollmentId?: string;
  search?: string;
  from?: Date;
  /** cursor: only events strictly older than this */
  before?: Date;
  limit?: number;
};

const empSelect = { id: true, firstName: true, lastName: true, employeeCode: true } as const;
const enrSelect = { id: true, employee: { select: empSelect }, course: { select: { id: true, title: true } } } as const;

type Enr = { id: string; employee: { id: string; firstName: string; lastName: string | null; employeeCode: string | null }; course: { id: string; title: string } };

const who = (e: Enr) => ({
  employee: { id: e.employee.id, name: `${e.employee.firstName} ${e.employee.lastName ?? ''}`.trim(), code: e.employee.employeeCode },
  course: { id: e.course.id, title: e.course.title },
  enrollmentId: e.id,
});

/**
 * Newest first. Each source list is capped at `limit`, so another page may exist when the merge overflows
 * or a source was capped. Several steps can share one timestamp (grading writes them together): the page
 * never ends in the middle of such a group, the whole group moves to the next page instead.
 */
export function mergeActivity(lists: ActivityEvent[][], limit: number): { events: ActivityEvent[]; nextBefore: string | null } {
  const all = lists.flat().sort((a, b) => b.at.getTime() - a.at.getTime());
  const more = all.length > limit || lists.some((l) => l.length >= limit);
  if (!more) return { events: all, nextBefore: null };
  let events = all.slice(0, limit);
  const edge = events[events.length - 1].at.getTime();
  // The group at the page edge may continue: in the overflow, or beyond a source that was capped.
  const split = all[limit]?.at.getTime() === edge || lists.some((l) => l.length >= limit && l[l.length - 1].at.getTime() === edge);
  let cut = edge;
  if (split) {
    const whole = events.filter((e) => e.at.getTime() !== edge);
    // If the page is one single timestamp, keep it (and move past it) rather than loop forever.
    if (whole.length) { events = whole; cut = edge + 1; }
  }
  return { events, nextBefore: new Date(cut).toISOString() };
}

@Injectable()
export class LearningActivityService {
  constructor(private prisma: PrismaService) {}

  async list(orgId: string, f: ActivityFilter) {
    const limit = Math.min(Math.max(f.limit ?? 50, 1), 200);
    const span = { ...(f.from ? { gte: f.from } : {}), ...(f.before ? { lt: f.before } : {}) };
    // Optional columns also skip rows that have not reached that step yet.
    const REQUIRED = new Set(['enrollment.createdAt', 'quizAttempt.startedAt', 'assignmentSubmission.createdAt', 'certificate.issuedAt']);
    const when = (model: string, field: string): any => (REQUIRED.has(`${model}.${field}`) ? span : { ...span, not: null });

    const enrWhere: Prisma.EnrollmentWhereInput = { orgId };
    if (f.employeeId) enrWhere.employeeId = f.employeeId;
    if (f.courseId) enrWhere.courseId = f.courseId;
    if (f.enrollmentId) enrWhere.id = f.enrollmentId;
    if (f.search) {
      const s = f.search.trim();
      enrWhere.employee = {
        OR: [
          { firstName: { contains: s, mode: 'insensitive' } },
          { lastName: { contains: s, mode: 'insensitive' } },
          { employeeCode: { contains: s, mode: 'insensitive' } },
        ],
      };
    }
    const take = limit;

    const enrollmentEvents = async (field: 'createdAt' | 'startedAt' | 'completedAt' | 'revokedAt', type: ActivityType) => {
      const rows = await this.prisma.enrollment.findMany({
        where: { ...enrWhere, [field]: when('enrollment', field) },
        orderBy: { [field]: 'desc' },
        take,
        select: { ...enrSelect, source: true, [field]: true },
      });
      return rows.map((r: any): ActivityEvent => ({
        at: r[field], type, item: null,
        detail: type === 'ENROLLED' ? (r.source === 'RULE' ? 'By assignment rule' : 'Added by HR') : null,
        ...who(r),
      }));
    };

    const lessonEvents = async (field: 'openedAt' | 'completedAt' | 'reviewedAt', type: ActivityType) => {
      const rows = await this.prisma.lessonProgress.findMany({
        where: { orgId, enrollment: enrWhere, [field]: when('lessonProgress', field), ...(type === 'PROOF_REVIEWED' ? { approvedById: { not: null }, lesson: { type: { not: 'ASSIGNMENT' as const } } } : {}) },
        orderBy: { [field]: 'desc' },
        take,
        select: { [field]: true, status: true, reviewNote: true, lesson: { select: { title: true, type: true } }, enrollment: { select: enrSelect } },
      });
      return rows.map((r: any): ActivityEvent => ({
        at: r[field], type, item: r.lesson.title,
        detail: type === 'PROOF_REVIEWED'
          ? `${r.status === 'REJECTED' ? 'Proof sent back' : 'Proof approved'}${r.reviewNote ? `: ${r.reviewNote}` : ''}`
          : null,
        ...who(r.enrollment),
      }));
    };

    const pendingProofs = async () => {
      const rows = await this.prisma.lessonProgress.findMany({
        where: { orgId, enrollment: enrWhere, status: 'PENDING_APPROVAL', updatedAt: span, lesson: { type: { not: 'ASSIGNMENT' as const } } },
        orderBy: { updatedAt: 'desc' },
        take,
        select: { updatedAt: true, lesson: { select: { title: true } }, enrollment: { select: enrSelect } },
      });
      return rows.map((r): ActivityEvent => ({ at: r.updatedAt, type: 'PROOF_SUBMITTED', item: r.lesson.title, detail: 'Waiting for review', ...who(r.enrollment as Enr) }));
    };

    const quizEvents = async (field: 'startedAt' | 'submittedAt', type: ActivityType) => {
      const rows = await this.prisma.quizAttempt.findMany({
        where: { orgId, enrollment: enrWhere, [field]: when('quizAttempt', field) },
        orderBy: { [field]: 'desc' },
        take,
        select: {
          [field]: true, attemptNo: true, scorePct: true, passed: true, focusLost: true, status: true,
          quiz: { select: { title: true, isExam: true } }, enrollment: { select: enrSelect },
        },
      });
      return rows.map((r: any): ActivityEvent => {
        const kind = r.quiz.isExam ? 'Exam' : 'Quiz';
        const parts = [`${kind} attempt ${r.attemptNo}`];
        if (type === 'QUIZ_SUBMITTED' && r.scorePct != null) parts.push(`${r.scorePct}% · ${r.passed ? 'passed' : 'failed'}`);
        if (type === 'QUIZ_SUBMITTED' && r.focusLost > 0) parts.push(`left the page ${r.focusLost}×`);
        return { at: r[field], type, item: r.quiz.title, detail: parts.join(' · '), ...who(r.enrollment) };
      });
    };

    const assignmentEvents = async (field: 'createdAt' | 'gradedAt', type: ActivityType) => {
      const rows = await this.prisma.assignmentSubmission.findMany({
        where: { orgId, enrollment: enrWhere, [field]: when('assignmentSubmission', field) },
        orderBy: { [field]: 'desc' },
        take,
        select: { [field]: true, attempt: true, status: true, score: true, lesson: { select: { title: true, maxScore: true } }, enrollment: { select: enrSelect } },
      });
      return rows.map((r: any): ActivityEvent => {
        const parts = [`Attempt ${r.attempt}`];
        if (type === 'ASSIGNMENT_GRADED') {
          parts.push(r.status === 'PASSED' ? 'passed' : 'sent back for changes');
          if (r.score != null) parts.push(`score ${r.score}${r.lesson.maxScore ? `/${r.lesson.maxScore}` : ''}`);
        }
        return { at: r[field], type, item: r.lesson.title, detail: parts.join(' · '), ...who(r.enrollment) };
      });
    };

    const certificateEvents = async (field: 'issuedAt' | 'revokedAt', type: ActivityType) => {
      const rows = await this.prisma.certificate.findMany({
        where: { orgId, enrollment: enrWhere, [field]: when('certificate', field) },
        orderBy: { [field]: 'desc' },
        take,
        select: { [field]: true, code: true, revokeReason: true, enrollment: { select: enrSelect } },
      });
      return rows.map((r: any): ActivityEvent => ({
        at: r[field], type, item: null,
        detail: type === 'CERTIFICATE_REVOKED' ? `${r.code}${r.revokeReason ? `: ${r.revokeReason}` : ''}` : r.code,
        ...who(r.enrollment),
      }));
    };

    const lists = await Promise.all([
      enrollmentEvents('createdAt', 'ENROLLED'),
      enrollmentEvents('startedAt', 'COURSE_STARTED'),
      enrollmentEvents('completedAt', 'COURSE_COMPLETED'),
      enrollmentEvents('revokedAt', 'ENROLLMENT_REVOKED'),
      lessonEvents('openedAt', 'LESSON_OPENED'),
      lessonEvents('completedAt', 'LESSON_COMPLETED'),
      lessonEvents('reviewedAt', 'PROOF_REVIEWED'),
      pendingProofs(),
      quizEvents('startedAt', 'QUIZ_STARTED'),
      quizEvents('submittedAt', 'QUIZ_SUBMITTED'),
      assignmentEvents('createdAt', 'ASSIGNMENT_SUBMITTED'),
      assignmentEvents('gradedAt', 'ASSIGNMENT_GRADED'),
      certificateEvents('issuedAt', 'CERTIFICATE_ISSUED'),
      certificateEvents('revokedAt', 'CERTIFICATE_REVOKED'),
    ]);
    return mergeActivity(lists, limit);
  }
}
