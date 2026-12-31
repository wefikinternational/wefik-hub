import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { LessonCompletionRule, LessonType } from '@prisma/client';

/** Employee statuses that lose LMS access (docs/LMS-PLAN.md §2). */
export const NO_LMS_STATUSES = ['EXITED', 'SEPARATED'];

/** Learning endpoints are for people, not API keys (an API key acts as ORG_ADMIN with no user id). */
export function rejectApiKey(user: any) {
  if (!user || user.isApiKey || !user.id) {
    throw new ForbiddenException('Learning endpoints cannot be used with an API key');
  }
}

/** Extract the 11-char YouTube video id from any common URL form (or a bare id). */
export function youtubeId(input?: string | null): string | null {
  if (!input) return null;
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\.|^m\./, '');
    if (host === 'youtu.be') return valid(u.pathname.slice(1).split('/')[0]);
    if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
      if (u.searchParams.get('v')) return valid(u.searchParams.get('v'));
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
      if (m) return valid(m[2]);
    }
  } catch {
    /* not a URL */
  }
  return null;

  function valid(id: string | null) {
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }
}

/** Extract a Google Drive / Docs file id. */
export function driveId(input?: string | null): string | null {
  if (!input) return null;
  try {
    const u = new URL(input.trim());
    if (!/(^|\.)google\.com$/.test(u.hostname)) return null;
    const m = u.pathname.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    if (m) return m[1];
    const id = u.searchParams.get('id');
    if (id && /^[A-Za-z0-9_-]{10,}$/.test(id)) return id;
  } catch {
    /* not a URL */
  }
  return null;
}

/** Only http(s) links are stored, so a learner can never be sent to javascript: etc. */
export function safeHttpUrl(input?: string | null): string | null {
  if (!input) return null;
  try {
    const u = new URL(input.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Validate a lesson's content fields and return what is stored. */
export function normalizeLesson(input: {
  type: LessonType;
  url?: string | null;
  content?: string | null;
  completionRule?: LessonCompletionRule | null;
}) {
  const { type } = input;
  let url: string | null = null;
  let providerId: string | null = null;
  let completionRule = input.completionRule ?? null;

  switch (type) {
    case 'YOUTUBE':
      providerId = youtubeId(input.url);
      if (!providerId) throw new BadRequestException('Enter a valid YouTube video link');
      url = `https://www.youtube.com/watch?v=${providerId}`;
      completionRule = completionRule ?? 'VIDEO_WATCHED_90';
      break;
    case 'DRIVE':
      providerId = driveId(input.url);
      if (!providerId) throw new BadRequestException('Enter a valid Google Drive / Docs link');
      url = safeHttpUrl(input.url);
      completionRule = completionRule ?? 'ACKNOWLEDGED';
      break;
    case 'UDEMY':
    case 'EXTERNAL_LINK':
    case 'FILE':
      url = safeHttpUrl(input.url);
      if (!url) throw new BadRequestException('Enter a valid http(s) link');
      completionRule = completionRule ?? (type === 'UDEMY' ? 'SELF_REPORT_WITH_PROOF' : 'OPENED');
      break;
    case 'TEXT':
      if (!input.content?.trim()) throw new BadRequestException('Text lessons need content');
      completionRule = completionRule ?? 'ACKNOWLEDGED';
      break;
    case 'ASSIGNMENT':
      if (!input.content?.trim()) throw new BadRequestException('Assignments need instructions');
      url = input.url ? safeHttpUrl(input.url) : null; // optional reference material
      if (input.url && !url) throw new BadRequestException('Enter a valid http(s) link');
      completionRule = 'TRAINER_GRADED';
      break;
  }

  // What each provider can actually prove (docs/LMS-PLAN.md §4).
  if (completionRule === 'VIDEO_WATCHED_90' && type !== 'YOUTUBE') {
    throw new BadRequestException('"Watched in full" can only be tracked for YouTube lessons');
  }
  if (completionRule === 'TRAINER_GRADED' && type !== 'ASSIGNMENT') {
    throw new BadRequestException('Only assignments are graded by a trainer');
  }
  if (type === 'UDEMY' && completionRule !== 'SELF_REPORT_WITH_PROOF') {
    throw new BadRequestException('Udemy lessons can only be completed by uploading proof');
  }

  return { url, providerId, content: input.content ?? null, completionRule };
}

/** Score settings for a lesson: only assignments are scored; passScore needs maxScore and may not exceed it. */
export function lessonScores(type: LessonType, maxScore?: number | null, passScore?: number | null) {
  if (type !== 'ASSIGNMENT') return { maxScore: null, passScore: null };
  const max = maxScore ?? null;
  const pass = passScore ?? null;
  if (pass != null && max == null) throw new BadRequestException('Set the maximum score before a pass mark');
  if (pass != null && max != null && pass > max) throw new BadRequestException('The pass mark cannot be more than the maximum score');
  return { maxScore: max, passScore: pass };
}

/** Merge [start, end] ranges (seconds) and return the merged list. */
export function mergeSegments(a: number[][], b: number[][]): number[][] {
  const all = [...a, ...b]
    .filter((s) => Array.isArray(s) && s.length === 2 && isFinite(s[0]) && isFinite(s[1]))
    .map(([s, e]) => [Math.max(0, Math.floor(s)), Math.max(0, Math.ceil(e))])
    .filter(([s, e]) => e > s)
    .sort((x, y) => x[0] - y[0]);
  const out: number[][] = [];
  for (const seg of all) {
    const last = out[out.length - 1];
    if (last && seg[0] <= last[1] + 1) last[1] = Math.max(last[1], seg[1]);
    else out.push([...seg]);
  }
  return out;
}

export function coveredSeconds(segments: number[][], durationSec: number) {
  return segments.reduce((sum, [s, e]) => sum + Math.max(0, Math.min(e, durationSec) - Math.min(s, durationSec)), 0);
}

/** How far the learner has watched without a gap, from the start. They may jump back, never past this. */
export function watchedFromStart(segments: number[][]) {
  return segments[0] && segments[0][0] <= 1 ? segments[0][1] : 0;
}

/** The whole video, except three seconds (players round, and the last frames often don't report). */
export function watchedInFull(segments: number[][], durationSec: number) {
  return durationSec > 0 && durationSec - coveredSeconds(segments, durationSec) <= 3;
}

/** Derived status: OVERDUE is never stored. */
export function effectiveStatus(e: { status: string; dueAt: Date | null }, now = new Date()) {
  if (e.status === 'REVOKED' || e.status === 'COMPLETED') return e.status;
  if (e.dueAt && e.dueAt < now) return 'OVERDUE';
  return e.status;
}

export function addDays(d: Date, days: number) {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

/** Fisher–Yates on a copy. */
export type SnapQuestion = {
  id: string; type: string; text: string; options: { id: string; text: string }[];
  correct: string[]; points: number; explanation: string | null;
};

const snap = (q: any): SnapQuestion => ({
  id: q.id, type: q.type, text: q.text, options: (q.options as any[]) ?? [], correct: (q.correct as string[]) ?? [],
  points: q.points ?? 1, explanation: q.explanation ?? null,
});

/**
 * The questions of one new attempt: the quiz's own questions plus `count` random questions
 * from each bank (all of them if the bank has fewer). Returns the snapshot (copied questions)
 * and the order shown to the learner (question ids + option order).
 */
export function buildAttemptQuestions(
  fixed: any[],
  draws: { count: number; questions: any[] }[],
  shuffle: boolean,
  shuffleFn: <T>(a: T[]) => T[] = shuffled,
) {
  const picked: any[] = [...fixed];
  const seen = new Set(fixed.map((q) => q.id));
  for (const d of draws) {
    const pool = d.questions.filter((q) => !seen.has(q.id));
    for (const q of shuffleFn(pool).slice(0, Math.max(0, d.count))) {
      picked.push(q);
      seen.add(q.id);
    }
  }
  const snapshot = picked.map(snap);
  const ordered = shuffle ? shuffleFn(snapshot) : snapshot;
  const questionOrder = ordered.map((q) => {
    const opts = q.options.map((o) => o.id);
    return { id: q.id, options: shuffle && q.type !== 'TRUE_FALSE' ? shuffleFn(opts) : opts };
  });
  return { snapshot, questionOrder };
}

export function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Quiz score averages that count each person's BEST submitted attempt per quiz once,
 * so a failed first try does not drag down a later pass (or a retaken quiz count twice).
 * `rows` = groupBy(['employeeId','quizId'], _max.scorePct). Returns the average per employee
 * and over all (employee, quiz) pairs; null when there is nothing to average.
 */
export function bestScoreAverages(rows: { employeeId: string; _max: { scorePct: number | null } }[]) {
  const per = new Map<string, { sum: number; n: number }>();
  let sum = 0, n = 0;
  for (const r of rows) {
    const v = r._max.scorePct;
    if (v == null) continue;
    const p = per.get(r.employeeId) ?? { sum: 0, n: 0 };
    p.sum += v; p.n++;
    per.set(r.employeeId, p);
    sum += v; n++;
  }
  const byEmployee = new Map([...per].map(([id, p]) => [id, Math.round(p.sum / p.n)]));
  return { byEmployee, overall: n ? Math.round(sum / n) : null };
}

const indiaDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/**
 * This week (Monday to Sunday, Indian time) and the run of days with learning.
 * Weekends without learning do not break a run, and neither does today while it is still going.
 */
export function learningWeek(finished: Date[], now = new Date()) {
  const active = new Set(finished.map(indiaDay));
  const today = new Date(`${indiaDay(now)}T00:00:00Z`);
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const shift = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
  const monday = shift(today, -((today.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => key(shift(monday, i))).map((date) => ({ date, active: active.has(date) }));
  let run = 0;
  for (let i = 0; i < 366; i++) {
    const d = shift(today, -i);
    if (active.has(key(d))) run++;
    else if (i > 0 && ![0, 6].includes(d.getUTCDay())) break;
  }
  return { days, run, finished: finished.filter((f) => indiaDay(f) >= key(monday)).length };
}
