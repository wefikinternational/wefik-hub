import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createDecipheriv, createHash, randomBytes } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { LearningProgressService } from './learning-progress.service';

type LibraryQuestion = { text: string; options: string[]; correct: number; explanation: string };
type LibraryLesson = {
  key: string; title: string; type: 'YOUTUBE' | 'TEXT' | 'ASSIGNMENT'; content: string;
  videoId?: string; videoSec?: number; credit?: string; maxScore?: number; passScore?: number;
  quiz?: { title: string; exam?: boolean; questions: LibraryQuestion[] };
};
export type LibraryCourse = {
  slug: string; title: string; category: string; description: string; minutes: number; passMark: number;
  modules: { title: string; lessons: LibraryLesson[] }[];
};

const FILE = join(process.cwd(), 'content', 'library.enc.json');
const KEY_URL = 'https://www.wefik.in/api/learning/library-key';

/** The same item always gets the same id, so a new version updates lessons and keeps everyone's progress. */
export function libraryId(...parts: string[]): string {
  const h = createHash('sha256').update(`wefik-library:${parts.join('/')}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function openLibrary(file: { iv: string; tag: string; data: string }, key: string): LibraryCourse[] {
  const box = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), Buffer.from(file.iv, 'base64'));
  box.setAuthTag(Buffer.from(file.tag, 'base64'));
  return JSON.parse(Buffer.concat([box.update(Buffer.from(file.data, 'base64')), box.final()]).toString('utf8')).courses;
}

/**
 * Puts WEFIK's own courses into the WEFIK company, once per library version.
 *
 * The code repository can be read by others and the library holds quiz answers, so the file is encrypted.
 * The key is kept by wefik.in. To get it we make a random word and send it; wefik.in asks us, at our own
 * public address, whether we made that word (`confirm`). Nobody else can answer yes.
 */
@Injectable()
export class LearningLibraryService implements OnApplicationBootstrap {
  private readonly logger = new Logger(LearningLibraryService.name);
  private words = new Map<string, number>();

  constructor(private prisma: PrismaService, private progress: LearningProgressService) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV !== 'production') return;
    setTimeout(() => void this.sync().catch((e) => this.logger.warn(`Course library: ${e.message}`)), 15_000).unref?.();
  }

  /** True once, for a word made here in the last two minutes. */
  confirm(word: string) {
    const until = this.words.get(word);
    this.words.delete(word);
    return { confirmed: !!until && until > Date.now() };
  }

  private async fetchKey(): Promise<string> {
    const word = randomBytes(32).toString('hex');
    this.words.set(word, Date.now() + 120_000);
    try {
      const res = await fetch(KEY_URL, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ word }), signal: AbortSignal.timeout(50_000),
      });
      if (!res.ok) throw new Error(`the key was refused (${res.status})`);
      return (await res.json()).key;
    } finally {
      this.words.delete(word);
    }
  }

  async sync() {
    const file = JSON.parse(readFileSync(FILE, 'utf8'));
    const org = await this.prisma.organization.findUnique({ where: { slug: 'wefik' }, select: { id: true } });
    if (!org) return 'no company';
    const newest = await this.prisma.course.aggregate({ where: { orgId: org.id }, _max: { libraryVersion: true } });
    if ((newest._max.libraryVersion ?? 0) >= file.version) return 'up to date';
    const courses = openLibrary(file, await this.fetchKey());
    for (const c of courses) await this.importCourse(org.id, c, file.version);
    this.logger.log(`Course library version ${file.version}: ${courses.length} courses`);
    return 'imported';
  }

  async importCourse(orgId: string, c: LibraryCourse, version: number) {
    const courseId = libraryId(orgId, c.slug);
    const rows = { modules: [] as any[], lessons: [] as any[], quizzes: [] as any[], questions: [] as Prisma.QuestionCreateManyInput[] };
    c.modules.forEach((m, mi) => {
      const moduleId = libraryId(orgId, c.slug, 'module', String(mi));
      rows.modules.push({ id: moduleId, orgId, courseId, title: m.title, sortOrder: mi });
      m.lessons.forEach((l, li) => {
        const lessonId = libraryId(orgId, c.slug, 'lesson', l.key);
        rows.lessons.push({
          id: lessonId, orgId, courseId, moduleId, title: l.title, type: l.type, sortOrder: li, content: l.content,
          url: l.videoId ? `https://www.youtube.com/watch?v=${l.videoId}` : null, providerId: l.videoId ?? null,
          durationSec: l.videoSec ?? null, credit: l.credit ?? null, maxScore: l.maxScore ?? null, passScore: l.passScore ?? null,
          completionRule: l.type === 'YOUTUBE' ? 'VIDEO_WATCHED_90' : l.type === 'ASSIGNMENT' ? 'TRAINER_GRADED' : 'ACKNOWLEDGED',
        });
        if (!l.quiz) return;
        const quizId = libraryId(orgId, c.slug, 'quiz', l.key);
        rows.quizzes.push({
          id: quizId, orgId, courseId, lessonId, title: l.quiz.title, passMark: c.passMark, shuffle: true, isExam: !!l.quiz.exam,
          revealAnswers: !l.quiz.exam, required: true, sortOrder: rows.quizzes.length,
        });
        l.quiz.questions.forEach((q, qi) => rows.questions.push({
          id: libraryId(orgId, c.slug, 'question', l.key, String(qi)), orgId, quizId, type: 'MCQ_SINGLE' as const, text: q.text, points: 1, sortOrder: qi,
          options: q.options.map((text, i) => ({ id: `o${i + 1}`, text })), correct: [`o${q.correct + 1}`], explanation: q.explanation,
        }));
      });
    });
    const details = {
      title: c.title, description: c.description, category: c.category, estimatedMinutes: c.minutes, sequential: true, certificateEnabled: true,
      librarySlug: c.slug, libraryVersion: version,
    };
    await this.prisma.$transaction(async (tx) => {
      // HR's own choice of published / archived is kept.
      await tx.course.upsert({ where: { id: courseId }, create: { id: courseId, orgId, status: 'PUBLISHED', ...details }, update: details });
      const put = async (table: any, list: any[]) => {
        const have = new Set((await table.findMany({ where: { id: { in: list.map((r) => r.id) } }, select: { id: true } })).map((r: any) => r.id));
        await table.createMany({ data: list.filter((r) => !have.has(r.id)) });
        for (const { id, ...data } of list.filter((r) => have.has(r.id))) await table.update({ where: { id }, data });
      };
      await put(tx.courseModule, rows.modules);
      await put(tx.lesson, rows.lessons);
      await put(tx.quiz, rows.quizzes);
      // Attempts keep their own copy of the questions, so these can be replaced.
      await tx.question.deleteMany({ where: { quizId: { in: rows.quizzes.map((q) => q.id) } } });
      await tx.question.createMany({ data: rows.questions });
    }, { timeout: 60_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    await this.progress.recomputeCourse(orgId, courseId);
  }
}
