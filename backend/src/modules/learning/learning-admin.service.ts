import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LearningSyncService } from './learning-sync.service';
import { LearningProgressService } from './learning-progress.service';
import {
  CreateCourseDto,
  EnrollmentFilterDto,
  GradeSubmissionDto,
  LessonDto,
  ManualEnrollDto,
  ModuleDto,
  PathDto,
  QuestionBankDto,
  QuestionDto,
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
import { IMPORT_MAX_ROWS, parseQuestionSheet } from './question-import';
import { NO_LMS_STATUSES, bestScoreAverages, effectiveStatus, lessonScores, normalizeLesson } from './learning.utils';

@Injectable()
export class LearningAdminService {
  private readonly logger = new Logger(LearningAdminService.name);

  constructor(
    private prisma: PrismaService,
    private sync: LearningSyncService,
    private progress: LearningProgressService,
    private storage: StorageService,
    private notifications: NotificationsService,
  ) {}

  // ── Courses ──────────────────────────────────────────────────────────────

  async listCourses(orgId: string, status?: string, search?: string) {
    const where: Prisma.CourseWhereInput = { orgId };
    if (status && ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) where.status = status as any;
    if (search) where.title = { contains: search, mode: 'insensitive' };
    const courses = await this.prisma.course.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: { _count: { select: { lessons: true, quizzes: true, modules: true } } },
    });
    const counts = await this.prisma.enrollment.groupBy({
      by: ['courseId', 'status'],
      where: { orgId, courseId: { in: courses.map((c) => c.id) } },
      _count: { _all: true },
    });
    return courses.map((c) => {
      const mine = counts.filter((x) => x.courseId === c.id);
      const n = (s: string) => mine.find((x) => x.status === s)?._count._all ?? 0;
      return {
        ...c,
        stats: {
          enrolled: n('NOT_STARTED') + n('IN_PROGRESS') + n('COMPLETED'),
          completed: n('COMPLETED'),
          inProgress: n('IN_PROGRESS'),
        },
      };
    });
  }

  async getCourse(orgId: string, id: string) {
    const course = await this.prisma.course.findFirst({
      where: { id, orgId },
      include: {
        modules: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: { lessons: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
        },
        quizzes: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            questions: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
            draws: { select: { bankId: true, count: true, bank: { select: { name: true, _count: { select: { questions: true } } } } } },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  createCourse(user: any, dto: CreateCourseDto) {
    return this.prisma.course.create({
      data: {
        orgId: user.orgId,
        title: dto.title.trim(),
        description: dto.description,
        thumbnailUrl: dto.thumbnailUrl,
        category: dto.category,
        estimatedMinutes: dto.estimatedMinutes,
        sequential: dto.sequential ?? false,
        certificateEnabled: dto.certificateEnabled ?? true,
        createdById: user.id,
      },
    });
  }

  async updateCourse(orgId: string, id: string, dto: UpdateCourseDto) {
    const course = await this.mustCourse(orgId, id);
    if (dto.status === 'PUBLISHED' && course.status !== 'PUBLISHED') {
      const lessons = await this.prisma.lesson.count({ where: { courseId: id } });
      const quizzes = await this.prisma.quiz.count({ where: { courseId: id } });
      if (lessons + quizzes === 0) throw new BadRequestException('Add at least one lesson or quiz before publishing');
      const emptyQuiz = await this.prisma.quiz.findFirst({ where: { courseId: id, questions: { none: {} }, draws: { none: {} } } });
      if (emptyQuiz) throw new BadRequestException(`Quiz "${emptyQuiz.title}" has no questions`);
    }
    const updated = await this.prisma.course.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        description: dto.description,
        thumbnailUrl: dto.thumbnailUrl,
        category: dto.category,
        estimatedMinutes: dto.estimatedMinutes,
        sequential: dto.sequential,
        certificateEnabled: dto.certificateEnabled,
        status: dto.status,
      },
    });
    if (dto.status && dto.status !== course.status) await this.sync.syncOrg(orgId);
    if (dto.sequential !== undefined && dto.sequential !== course.sequential) {
      void this.progress.recomputeCourse(orgId, id).catch(() => {});
    }
    return updated;
  }

  async deleteCourse(orgId: string, id: string) {
    const course = await this.mustCourse(orgId, id);
    const active = await this.prisma.enrollment.count({ where: { courseId: id, status: { not: 'REVOKED' } } });
    if (active > 0) {
      throw new ConflictException(`${active} employee(s) are enrolled. Archive the course instead of deleting it.`);
    }
    await this.prisma.course.delete({ where: { id } });
    return course;
  }

  async duplicateCourse(user: any, id: string) {
    const src = await this.getCourse(user.orgId, id);
    return this.prisma.$transaction(async (tx) => {
      const copy = await tx.course.create({
        data: {
          orgId: user.orgId,
          title: `${src.title} (copy)`,
          description: src.description,
          thumbnailUrl: src.thumbnailUrl,
          category: src.category,
          estimatedMinutes: src.estimatedMinutes,
          sequential: src.sequential,
          createdById: user.id,
        },
      });
      const lessonMap = new Map<string, string>();
      for (const m of src.modules) {
        const nm = await tx.courseModule.create({
          data: { orgId: user.orgId, courseId: copy.id, title: m.title, sortOrder: m.sortOrder },
        });
        for (const l of m.lessons) {
          const nl = await tx.lesson.create({
            data: {
              orgId: user.orgId, courseId: copy.id, moduleId: nm.id, title: l.title, type: l.type,
              url: l.url, providerId: l.providerId, content: l.content, durationSec: l.durationSec,
              completionRule: l.completionRule, sortOrder: l.sortOrder, maxScore: l.maxScore, passScore: l.passScore,
            },
          });
          lessonMap.set(l.id, nl.id);
        }
      }
      for (const q of src.quizzes) {
        const nq = await tx.quiz.create({
          data: {
            orgId: user.orgId, courseId: copy.id, lessonId: q.lessonId ? lessonMap.get(q.lessonId) ?? null : null,
            title: q.title, description: q.description, passMark: q.passMark, timeLimitSec: q.timeLimitSec,
            maxAttempts: q.maxAttempts, shuffle: q.shuffle, unlockMode: q.unlockMode, required: q.required,
            sortOrder: q.sortOrder, isExam: q.isExam, revealAnswers: q.revealAnswers,
          },
        });
        if (q.draws.length) {
          await tx.quizBankDraw.createMany({
            data: q.draws.map((d) => ({ orgId: user.orgId, quizId: nq.id, bankId: d.bankId, count: d.count })),
          });
        }
        if (q.questions.length) {
          await tx.question.createMany({
            data: q.questions.map((qq) => ({
              orgId: user.orgId, quizId: nq.id, type: qq.type, text: qq.text, options: qq.options as any,
              correct: qq.correct as any, points: qq.points, explanation: qq.explanation, sortOrder: qq.sortOrder,
            })),
          });
        }
      }
      return copy;
    });
  }

  // ── Modules & lessons ────────────────────────────────────────────────────

  async createModule(orgId: string, courseId: string, dto: ModuleDto) {
    await this.mustCourse(orgId, courseId);
    const last = await this.prisma.courseModule.aggregate({ where: { courseId }, _max: { sortOrder: true } });
    return this.prisma.courseModule.create({
      data: { orgId, courseId, title: dto.title.trim(), sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
  }

  async updateModule(orgId: string, id: string, dto: ModuleDto) {
    await this.mustModule(orgId, id);
    return this.prisma.courseModule.update({ where: { id }, data: { title: dto.title.trim() } });
  }

  async deleteModule(orgId: string, id: string) {
    const m = await this.mustModule(orgId, id);
    await this.prisma.courseModule.delete({ where: { id } });
    void this.progress.recomputeCourse(orgId, m.courseId).catch(() => {});
    return m;
  }

  async reorder(orgId: string, courseId: string, dto: ReorderCourseDto) {
    await this.mustCourse(orgId, courseId);
    const modules = await this.prisma.courseModule.findMany({ where: { courseId }, select: { id: true } });
    const lessons = await this.prisma.lesson.findMany({ where: { courseId }, select: { id: true } });
    const modIds = new Set(modules.map((m) => m.id));
    const lesIds = new Set(lessons.map((l) => l.id));
    for (const m of dto.modules) {
      if (!modIds.has(m.id)) throw new BadRequestException('Module does not belong to this course');
      for (const l of m.lessonIds) if (!lesIds.has(l)) throw new BadRequestException('Lesson does not belong to this course');
    }
    await this.prisma.$transaction([
      ...dto.modules.map((m, i) => this.prisma.courseModule.update({ where: { id: m.id }, data: { sortOrder: i } })),
      ...dto.modules.flatMap((m) =>
        m.lessonIds.map((lid, j) => this.prisma.lesson.update({ where: { id: lid }, data: { sortOrder: j, moduleId: m.id } })),
      ),
    ]);
    void this.progress.recomputeCourse(orgId, courseId).catch(() => {});
    return this.getCourse(orgId, courseId);
  }

  async createLesson(orgId: string, moduleId: string, dto: LessonDto) {
    const m = await this.mustModule(orgId, moduleId);
    const norm = normalizeLesson(dto);
    const scores = lessonScores(dto.type, dto.maxScore, dto.passScore);
    const last = await this.prisma.lesson.aggregate({ where: { moduleId }, _max: { sortOrder: true } });
    const lesson = await this.prisma.lesson.create({
      data: {
        orgId, courseId: m.courseId, moduleId, title: dto.title.trim(), type: dto.type,
        ...norm, ...scores, durationSec: dto.durationSec ?? null, sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    void this.progress.recomputeCourse(orgId, m.courseId).catch(() => {});
    return lesson;
  }

  async updateLesson(orgId: string, id: string, dto: UpdateLessonDto) {
    const lesson = await this.prisma.lesson.findFirst({ where: { id, orgId } });
    if (!lesson) throw new NotFoundException('Lesson not found');
    if (dto.moduleId && dto.moduleId !== lesson.moduleId) {
      const target = await this.mustModule(orgId, dto.moduleId);
      if (target.courseId !== lesson.courseId) throw new BadRequestException('Module belongs to another course');
    }
    const touchesContent = dto.type !== undefined || dto.url !== undefined || dto.content !== undefined || dto.completionRule !== undefined;
    const norm = touchesContent
      ? normalizeLesson({
          type: dto.type ?? lesson.type,
          url: dto.url !== undefined ? dto.url : lesson.url,
          content: dto.content !== undefined ? dto.content : lesson.content,
          completionRule: dto.completionRule ?? (dto.type && dto.type !== lesson.type ? null : lesson.completionRule),
        })
      : {};
    const type = dto.type ?? lesson.type;
    const scores =
      dto.maxScore !== undefined || dto.passScore !== undefined || dto.type !== undefined
        ? lessonScores(
            type,
            dto.maxScore !== undefined ? dto.maxScore : lesson.maxScore,
            dto.passScore !== undefined ? dto.passScore : lesson.passScore,
          )
        : {};
    return this.prisma.lesson.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        type: dto.type,
        moduleId: dto.moduleId,
        durationSec: dto.durationSec,
        ...norm,
        ...scores,
      },
    });
  }

  async deleteLesson(orgId: string, id: string) {
    const lesson = await this.prisma.lesson.findFirst({ where: { id, orgId } });
    if (!lesson) throw new NotFoundException('Lesson not found');
    await this.prisma.lesson.delete({ where: { id } });
    void this.progress.recomputeCourse(orgId, lesson.courseId).catch(() => {});
    return lesson;
  }

  // ── Quizzes ──────────────────────────────────────────────────────────────

  async createQuiz(orgId: string, courseId: string, dto: QuizDto) {
    await this.mustCourse(orgId, courseId);
    if (dto.lessonId) await this.mustLessonInCourse(orgId, courseId, dto.lessonId);
    const last = await this.prisma.quiz.aggregate({ where: { courseId }, _max: { sortOrder: true } });
    const quiz = await this.prisma.quiz.create({
      data: {
        orgId, courseId, lessonId: dto.lessonId ?? null, title: dto.title.trim(), description: dto.description,
        passMark: dto.passMark ?? 60, timeLimitSec: dto.timeLimitSec ?? null, maxAttempts: dto.maxAttempts ?? null,
        shuffle: dto.isExam ? true : dto.shuffle ?? false, unlockMode: dto.unlockMode ?? 'AUTO_AFTER_PREREQS', required: dto.required ?? true,
        isExam: dto.isExam ?? false, revealAnswers: dto.isExam ? false : dto.revealAnswers ?? true,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    void this.progress.recomputeCourse(orgId, courseId).catch(() => {});
    return quiz;
  }

  async updateQuiz(orgId: string, id: string, dto: UpdateQuizDto) {
    const quiz = await this.mustQuiz(orgId, id);
    if (dto.lessonId) await this.mustLessonInCourse(orgId, quiz.courseId, dto.lessonId);
    const updated = await this.prisma.quiz.update({
      where: { id },
      data: {
        title: dto.title?.trim(),
        description: dto.description,
        lessonId: dto.lessonId === undefined ? undefined : dto.lessonId || null,
        passMark: dto.passMark,
        timeLimitSec: dto.timeLimitSec === undefined ? undefined : dto.timeLimitSec || null,
        maxAttempts: dto.maxAttempts === undefined ? undefined : dto.maxAttempts || null,
        shuffle: (dto.isExam ?? quiz.isExam) ? true : dto.shuffle,
        isExam: dto.isExam,
        revealAnswers: (dto.isExam ?? quiz.isExam) ? false : dto.revealAnswers,
        unlockMode: dto.unlockMode,
        required: dto.required,
      },
    });
    void this.progress.recomputeCourse(orgId, quiz.courseId).catch(() => {});
    return updated;
  }

  async deleteQuiz(orgId: string, id: string) {
    const quiz = await this.mustQuiz(orgId, id);
    await this.prisma.quiz.delete({ where: { id } });
    void this.progress.recomputeCourse(orgId, quiz.courseId).catch(() => {});
    return quiz;
  }

  /** Replace all questions of a quiz. Past attempts keep their stored score. */
  async syncQuestions(orgId: string, quizId: string, dto: SyncQuestionsDto) {
    await this.mustQuiz(orgId, quizId);
    const rows = dto.questions.map((q, i) => ({ ...this.validateQuestion(q, i + 1), orgId, quizId, sortOrder: i }));
    await this.prisma.$transaction([
      this.prisma.question.deleteMany({ where: { quizId } }),
      this.prisma.question.createMany({ data: rows }),
    ]);
    return this.prisma.question.findMany({ where: { quizId }, orderBy: { sortOrder: 'asc' } });
  }

  /** Replace the "draw N random questions from bank X" settings of a quiz. */
  async setDraws(orgId: string, quizId: string, dto: QuizDrawsDto) {
    const quiz = await this.mustQuiz(orgId, quizId);
    const ids = dto.draws.map((d) => d.bankId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Each bank can be used once per quiz');
    const banks = await this.prisma.questionBank.findMany({
      where: { orgId, id: { in: ids } },
      select: { id: true, name: true, _count: { select: { questions: true } } },
    });
    if (banks.length !== ids.length) throw new BadRequestException('Question bank not found');
    for (const d of dto.draws) {
      const b = banks.find((x) => x.id === d.bankId)!;
      if (d.count > b._count.questions) {
        throw new BadRequestException(`"${b.name}" has only ${b._count.questions} question(s)`);
      }
    }
    await this.prisma.$transaction([
      this.prisma.quizBankDraw.deleteMany({ where: { quizId } }),
      this.prisma.quizBankDraw.createMany({ data: dto.draws.map((d) => ({ orgId, quizId, bankId: d.bankId, count: d.count })) }),
    ]);
    void this.progress.recomputeCourse(orgId, quiz.courseId).catch(() => {});
    return this.prisma.quizBankDraw.findMany({ where: { quizId }, select: { bankId: true, count: true } });
  }

  // ── Question banks ───────────────────────────────────────────────────────

  async listBanks(orgId: string) {
    const banks = await this.prisma.questionBank.findMany({
      where: { orgId },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { questions: true } },
        draws: { select: { count: true, quiz: { select: { id: true, title: true, course: { select: { id: true, title: true } } } } } },
      },
    });
    return banks.map(({ draws, _count, ...b }) => ({
      ...b, questionCount: _count.questions, usedBy: draws.map((d) => ({ ...d.quiz, count: d.count })),
    }));
  }

  async getBank(orgId: string, id: string) {
    const bank = await this.prisma.questionBank.findFirst({
      where: { id, orgId },
      include: { questions: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] } },
    });
    if (!bank) throw new NotFoundException('Question bank not found');
    return bank;
  }

  async createBank(orgId: string, dto: QuestionBankDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name is required');
    if (await this.prisma.questionBank.findFirst({ where: { orgId, name } })) throw new ConflictException('A bank with this name already exists');
    return this.prisma.questionBank.create({ data: { orgId, name, description: dto.description?.trim() || null } });
  }

  async updateBank(orgId: string, id: string, dto: UpdateQuestionBankDto) {
    await this.getBank(orgId, id);
    const name = dto.name?.trim();
    if (dto.name !== undefined && !name) throw new BadRequestException('Name is required');
    if (name && (await this.prisma.questionBank.findFirst({ where: { orgId, name, id: { not: id } } }))) {
      throw new ConflictException('A bank with this name already exists');
    }
    return this.prisma.questionBank.update({
      where: { id },
      data: { name, description: dto.description === undefined ? undefined : dto.description.trim() || null },
    });
  }

  async deleteBank(orgId: string, id: string) {
    const bank = await this.getBank(orgId, id);
    const used = await this.prisma.quizBankDraw.findFirst({ where: { bankId: id }, include: { quiz: { select: { title: true } } } });
    if (used) throw new ConflictException(`This bank is used by "${used.quiz.title}". Remove it from that quiz first.`);
    await this.prisma.questionBank.delete({ where: { id } });
    return { id, name: bank.name };
  }

  /**
   * Replace all questions of a bank. Attempts already started keep their own copy;
   * a quiz drawing more questions than the bank now has draws what is left.
   */
  async syncBankQuestions(orgId: string, bankId: string, dto: SyncQuestionsDto) {
    await this.getBank(orgId, bankId);
    const rows = dto.questions.map((q, i) => ({ ...this.validateQuestion(q, i + 1), orgId, bankId, sortOrder: i }));
    const needed = await this.prisma.quizBankDraw.findFirst({
      where: { bankId, count: { gt: rows.length } },
      include: { quiz: { select: { title: true } } },
    });
    if (needed) {
      throw new BadRequestException(`"${needed.quiz.title}" draws ${needed.count} questions from this bank; keep at least that many`);
    }
    await this.prisma.$transaction([
      this.prisma.bankQuestion.deleteMany({ where: { bankId } }),
      this.prisma.bankQuestion.createMany({ data: rows }),
    ]);
    return this.getBank(orgId, bankId);
  }

  /**
   * Adds (or with `replace`, swaps in) questions from a CSV/Excel file. `dryRun` checks the file and
   * returns the problems and a preview without saving. A file with any bad row saves nothing.
   */
  async importBankQuestions(orgId: string, bankId: string, file: Buffer, opts: { replace: boolean; dryRun: boolean }) {
    const bank = await this.getBank(orgId, bankId);
    const { questions, errors } = parseQuestionSheet(file);
    const rows: any[] = [];
    for (const q of questions) {
      try {
        rows.push({ ...this.validateQuestion(q as any, q.row, 'Row'), row: q.row });
      } catch (e: any) {
        errors.push(e?.message ?? `Row ${q.row}: invalid question`);
      }
    }
    const total = (opts.replace ? 0 : bank.questions.length) + rows.length;
    if (total > IMPORT_MAX_ROWS) errors.push(`A bank can hold at most ${IMPORT_MAX_ROWS} questions (this would make ${total}).`);
    if (opts.replace) {
      const needed = await this.prisma.quizBankDraw.findFirst({ where: { bankId, count: { gt: rows.length } }, include: { quiz: { select: { title: true } } } });
      if (needed) errors.push(`"${needed.quiz.title}" draws ${needed.count} questions from this bank, so replacing needs at least that many.`);
    }
    errors.sort((a, b) => (Number(a.match(/^Row (\d+)/)?.[1] ?? 1e9) - Number(b.match(/^Row (\d+)/)?.[1] ?? 1e9)));
    const summary = {
      valid: rows.length,
      existing: bank.questions.length,
      total,
      replace: opts.replace,
      errors: errors.slice(0, 50),
      errorCount: errors.length,
      preview: rows.slice(0, 5).map((r) => ({ row: r.row, type: r.type, text: r.text, options: r.options, correct: r.correct, points: r.points })),
    };
    if (opts.dryRun) return { ...summary, saved: false };
    if (errors.length) throw new BadRequestException(`Nothing was imported. Fix these rows first: ${errors.slice(0, 10).join(' · ')}${errors.length > 10 ? ` (and ${errors.length - 10} more)` : ''}`);

    const start = opts.replace ? 0 : bank.questions.reduce((m, q) => Math.max(m, q.sortOrder + 1), 0);
    const data = rows.map(({ row, ...r }, i) => ({ ...r, orgId, bankId, sortOrder: start + i }));
    await this.prisma.$transaction([
      ...(opts.replace ? [this.prisma.bankQuestion.deleteMany({ where: { bankId } })] : []),
      this.prisma.bankQuestion.createMany({ data }),
    ]);
    return { ...summary, saved: true, name: bank.name };
  }

  private validateQuestion(q: QuestionDto, n: number, label = 'Question') {
    const fail = (m: string) => { throw new BadRequestException(`${label} ${n}: ${m}`); };
    let options = q.options ?? [];
    const correct = (q.correct ?? []).map((c) => String(c).trim()).filter(Boolean);
    if (!q.text?.trim()) fail('text is required');
    if (q.type === 'TRUE_FALSE') {
      options = [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }];
      if (correct.length !== 1 || !['true', 'false'].includes(correct[0])) fail('pick True or False as the answer');
    } else if (q.type === 'MCQ_SINGLE' || q.type === 'MCQ_MULTI') {
      if (options.length < 2) fail('add at least two options');
      const ids = new Set(options.map((o) => o.id));
      if (ids.size !== options.length) fail('option ids must be unique');
      if (options.some((o) => !o.text?.trim())) fail('options cannot be empty');
      if (correct.some((c) => !ids.has(c))) fail('answer must be one of the options');
      if (q.type === 'MCQ_SINGLE' && correct.length !== 1) fail('pick exactly one correct option');
      if (q.type === 'MCQ_MULTI' && correct.length < 1) fail('pick at least one correct option');
    } else if (q.type === 'SHORT') {
      options = [];
      if (correct.length < 1) fail('add at least one accepted answer');
    }
    return {
      type: q.type,
      text: q.text.trim(),
      options: options as any,
      correct: correct as any,
      points: q.points ?? 1,
      explanation: q.explanation ?? null,
    };
  }

  // ── Paths ────────────────────────────────────────────────────────────────

  listPaths(orgId: string) {
    return this.prisma.learningPath.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        courses: { orderBy: { sortOrder: 'asc' }, include: { course: { select: { id: true, title: true, status: true } } } },
        _count: { select: { rules: true } },
      },
    });
  }

  async createPath(user: any, dto: PathDto) {
    const courseIds = await this.validCourseIds(user.orgId, dto.courseIds ?? []);
    const path = await this.prisma.learningPath.create({
      data: {
        orgId: user.orgId, title: dto.title.trim(), description: dto.description, active: dto.active ?? true,
        createdById: user.id,
        courses: { create: courseIds.map((courseId, i) => ({ orgId: user.orgId, courseId, sortOrder: i })) },
      },
    });
    return path;
  }

  async updatePath(orgId: string, id: string, dto: UpdatePathDto) {
    const path = await this.prisma.learningPath.findFirst({ where: { id, orgId } });
    if (!path) throw new NotFoundException('Path not found');
    const courseIds = dto.courseIds ? await this.validCourseIds(orgId, dto.courseIds) : null;
    await this.prisma.$transaction(async (tx) => {
      await tx.learningPath.update({
        where: { id },
        data: { title: dto.title?.trim(), description: dto.description, active: dto.active },
      });
      if (courseIds) {
        await tx.learningPathCourse.deleteMany({ where: { pathId: id } });
        await tx.learningPathCourse.createMany({
          data: courseIds.map((courseId, i) => ({ orgId, pathId: id, courseId, sortOrder: i })),
        });
      }
    });
    await this.sync.syncOrg(orgId);
    return path;
  }

  async deletePath(orgId: string, id: string) {
    const path = await this.prisma.learningPath.findFirst({ where: { id, orgId } });
    if (!path) throw new NotFoundException('Path not found');
    await this.prisma.learningPath.delete({ where: { id } });
    await this.sync.syncOrg(orgId);
    return path;
  }

  private async validCourseIds(orgId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return [];
    const found = await this.prisma.course.count({ where: { orgId, id: { in: unique } } });
    if (found !== unique.length) throw new BadRequestException('One or more courses were not found');
    return unique;
  }

  // ── Rules ────────────────────────────────────────────────────────────────

  async listRules(orgId: string) {
    const rules = await this.prisma.assignmentRule.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, status: true } },
        path: { select: { id: true, title: true } },
        _count: { select: { enrollments: true } },
      },
    });
    // Resolve target names in bulk.
    const ids = (t: string) => rules.filter((r) => r.targetType === t && r.targetId).map((r) => r.targetId!);
    const [deps, desigs, levels, emps] = await Promise.all([
      this.prisma.department.findMany({ where: { orgId, id: { in: ids('DEPARTMENT') } }, select: { id: true, name: true } }),
      this.prisma.designation.findMany({ where: { orgId, id: { in: ids('DESIGNATION') } }, select: { id: true, name: true } }),
      this.prisma.level.findMany({ where: { orgId, id: { in: ids('LEVEL') } }, select: { id: true, name: true } }),
      this.prisma.employee.findMany({
        where: { orgId, id: { in: ids('EMPLOYEE') } },
        select: { id: true, firstName: true, lastName: true, employeeCode: true },
      }),
    ]);
    const names = new Map<string, string>([
      ...deps.map((d) => [d.id, d.name] as [string, string]),
      ...desigs.map((d) => [d.id, d.name] as [string, string]),
      ...levels.map((l) => [l.id, l.name] as [string, string]),
      ...emps.map((e) => [e.id, `${e.firstName} ${e.lastName} (${e.employeeCode})`] as [string, string]),
    ]);
    return rules.map((r) => ({
      ...r,
      targetName: r.targetType === 'ALL' ? 'All employees' : names.get(r.targetId ?? '') ?? '(removed)',
    }));
  }

  async createRule(user: any, dto: RuleDto) {
    const data = await this.validateRule(user.orgId, dto);
    const rule = await this.prisma.assignmentRule.create({
      data: { ...data, orgId: user.orgId, createdById: user.id },
    });
    const result = await this.sync.syncOrg(user.orgId);
    return { ...rule, sync: result };
  }

  async updateRule(orgId: string, id: string, dto: UpdateRuleDto) {
    const rule = await this.prisma.assignmentRule.findFirst({ where: { id, orgId } });
    if (!rule) throw new NotFoundException('Rule not found');
    const merged: RuleDto = {
      name: dto.name !== undefined ? dto.name : rule.name ?? undefined,
      targetType: dto.targetType ?? rule.targetType,
      targetId: dto.targetId !== undefined ? dto.targetId || undefined : rule.targetId ?? undefined,
      courseId: dto.courseId !== undefined ? dto.courseId || undefined : rule.courseId ?? undefined,
      pathId: dto.pathId !== undefined ? dto.pathId || undefined : rule.pathId ?? undefined,
      mandatory: dto.mandatory ?? rule.mandatory,
      dueInDays: dto.dueInDays !== undefined ? dto.dueInDays || undefined : rule.dueInDays ?? undefined,
      active: dto.active ?? rule.active,
    };
    const data = await this.validateRule(orgId, merged);
    const updated = await this.prisma.assignmentRule.update({ where: { id }, data });
    const result = await this.sync.syncOrg(orgId);
    return { ...updated, sync: result };
  }

  async deleteRule(orgId: string, id: string) {
    const rule = await this.prisma.assignmentRule.findFirst({ where: { id, orgId } });
    if (!rule) throw new NotFoundException('Rule not found');
    await this.prisma.assignmentRule.delete({ where: { id } });
    const result = await this.sync.syncOrg(orgId);
    return { ...rule, sync: result };
  }

  private async validateRule(orgId: string, dto: RuleDto) {
    if (!!dto.courseId === !!dto.pathId) throw new BadRequestException('Pick either a course or a learning path');
    if (dto.courseId && !(await this.prisma.course.count({ where: { id: dto.courseId, orgId } }))) {
      throw new BadRequestException('Course not found');
    }
    if (dto.pathId && !(await this.prisma.learningPath.count({ where: { id: dto.pathId, orgId } }))) {
      throw new BadRequestException('Learning path not found');
    }
    let targetId: string | null = null;
    if (dto.targetType !== 'ALL') {
      if (!dto.targetId) throw new BadRequestException('Pick who this rule applies to');
      const exists =
        dto.targetType === 'DEPARTMENT' ? await this.prisma.department.count({ where: { id: dto.targetId, orgId } })
        : dto.targetType === 'DESIGNATION' ? await this.prisma.designation.count({ where: { id: dto.targetId, orgId } })
        : dto.targetType === 'LEVEL' ? await this.prisma.level.count({ where: { id: dto.targetId, orgId } })
        : await this.prisma.employee.count({ where: { id: dto.targetId, orgId } });
      if (!exists) throw new BadRequestException('Target not found in this organization');
      targetId = dto.targetId;
    }
    return {
      name: dto.name?.trim() || null,
      targetType: dto.targetType,
      targetId,
      courseId: dto.courseId ?? null,
      pathId: dto.pathId ?? null,
      mandatory: dto.mandatory ?? true,
      dueInDays: dto.dueInDays ?? null,
      active: dto.active ?? true,
    };
  }

  // ── Enrollments ──────────────────────────────────────────────────────────

  async listEnrollments(orgId: string, f: EnrollmentFilterDto) {
    const now = new Date();
    const where: Prisma.EnrollmentWhereInput = { orgId };
    if (f.courseId) where.courseId = f.courseId;
    if (f.employeeId) where.employeeId = f.employeeId;
    const emp: Prisma.EmployeeWhereInput = {};
    if (f.departmentId) emp.departmentId = f.departmentId;
    if (f.search) {
      emp.OR = [
        { firstName: { contains: f.search, mode: 'insensitive' } },
        { lastName: { contains: f.search, mode: 'insensitive' } },
        { employeeCode: { contains: f.search, mode: 'insensitive' } },
        { email: { contains: f.search, mode: 'insensitive' } },
      ];
    }
    if (Object.keys(emp).length) where.employee = emp;
    if (f.status === 'OVERDUE') {
      where.status = { in: ['NOT_STARTED', 'IN_PROGRESS'] };
      where.dueAt = { lt: now };
    } else if (f.status === 'NOT_STARTED' || f.status === 'IN_PROGRESS') {
      where.status = f.status;
      where.OR = [{ dueAt: null }, { dueAt: { gte: now } }];
    } else if (f.status) {
      where.status = f.status as any;
    } else {
      where.status = { not: 'REVOKED' };
    }

    const page = f.page ?? 1;
    const limit = f.limit ?? 50;
    const [total, rows] = await Promise.all([
      this.prisma.enrollment.count({ where }),
      this.prisma.enrollment.findMany({
        where,
        orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          course: { select: { id: true, title: true, status: true } },
          rule: { select: { id: true, name: true, targetType: true } },
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true, status: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);
    // TransformInterceptor keeps only `data` and `meta`.
    return {
      data: rows.map((r) => ({ ...r, effectiveStatus: effectiveStatus(r, now) })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async enrollmentDetail(orgId: string, id: string) {
    const e = await this.prisma.enrollment.findFirst({
      where: { id, orgId },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
    });
    if (!e) throw new NotFoundException('Enrollment not found');
    const state = await this.progress.buildState(this.prisma, id);
    const attempts = await this.prisma.quizAttempt.findMany({
      where: { enrollmentId: id },
      orderBy: { startedAt: 'desc' },
      select: { id: true, quizId: true, attemptNo: true, status: true, scorePct: true, passed: true, startedAt: true, submittedAt: true, focusLost: true },
    });
    return { employee: e.employee, ...state, course: { id: state.course.id, title: state.course.title, sequential: state.course.sequential }, attempts };
  }

  async manualEnroll(user: any, dto: ManualEnrollDto) {
    const course = await this.mustCourse(user.orgId, dto.courseId);
    if (course.status !== 'PUBLISHED') throw new BadRequestException('Publish the course before enrolling people');
    const ids = [...new Set(dto.employeeIds)];
    const emps = await this.prisma.employee.findMany({
      where: { orgId: user.orgId, id: { in: ids } },
      select: { id: true, status: true, userId: true },
    });
    if (emps.length !== ids.length) throw new BadRequestException('One or more employees were not found');
    const dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    let created = 0, updated = 0, skipped = 0;
    for (const emp of emps) {
      if (NO_LMS_STATUSES.includes(emp.status)) { skipped++; continue; }
      const existing = await this.prisma.enrollment.findUnique({
        where: { employeeId_courseId: { employeeId: emp.id, courseId: course.id } },
      });
      if (!existing) {
        await this.prisma.enrollment.create({
          data: {
            orgId: user.orgId, employeeId: emp.id, courseId: course.id, source: 'MANUAL',
            assignedById: user.id, mandatory: dto.mandatory ?? true, dueAt,
          },
        });
        created++;
        if (emp.userId) this.notifyAssigned(user, emp.userId, course.title);
      } else if (existing.status === 'REVOKED') {
        await this.prisma.enrollment.update({
          where: { id: existing.id },
          data: {
            source: 'MANUAL', ruleId: null, assignedById: user.id, revokedAt: null,
            mandatory: dto.mandatory ?? existing.mandatory, dueAt: dueAt ?? existing.dueAt,
            status: existing.completedAt ? 'COMPLETED' : existing.startedAt ? 'IN_PROGRESS' : 'NOT_STARTED',
          },
        });
        updated++;
        if (emp.userId) this.notifyAssigned(user, emp.userId, course.title);
      } else {
        skipped++;
      }
    }
    return { created, reinstated: updated, skipped };
  }

  async updateEnrollment(orgId: string, id: string, dto: UpdateEnrollmentDto) {
    const e = await this.prisma.enrollment.findFirst({ where: { id, orgId } });
    if (!e) throw new NotFoundException('Enrollment not found');
    return this.prisma.enrollment.update({
      where: { id },
      data: {
        dueAt: dto.dueAt === undefined ? undefined : dto.dueAt ? new Date(dto.dueAt) : null,
        mandatory: dto.mandatory,
      },
    });
  }

  /** HR revoke: becomes MANUAL so the rule engine never silently brings it back. */
  async revokeEnrollment(orgId: string, id: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { id, orgId } });
    if (!e) throw new NotFoundException('Enrollment not found');
    if (e.status === 'REVOKED') return e;
    return this.prisma.enrollment.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date(), source: 'MANUAL', ruleId: null },
    });
  }

  async reinstateEnrollment(user: any, id: string) {
    const e = await this.prisma.enrollment.findFirst({
      where: { id, orgId: user.orgId },
      include: { employee: { select: { status: true } } },
    });
    if (!e) throw new NotFoundException('Enrollment not found');
    if (e.status !== 'REVOKED') return e;
    if (NO_LMS_STATUSES.includes(e.employee.status)) throw new BadRequestException('Employee has exited');
    await this.prisma.enrollment.update({
      where: { id },
      data: { status: 'NOT_STARTED', revokedAt: null, source: 'MANUAL', assignedById: user.id },
    });
    await this.progress.recompute(this.prisma, id);
    return this.prisma.enrollment.findUnique({ where: { id } });
  }

  syncNow(orgId: string) {
    return this.sync.syncOrg(orgId);
  }

  // ── Grading: proofs & quiz unlocks ───────────────────────────────────────

  listProofs(orgId: string, status = 'PENDING_APPROVAL') {
    return this.prisma.lessonProgress.findMany({
      where: {
        orgId,
        status: status as any,
        lesson: { completionRule: 'SELF_REPORT_WITH_PROOF' },
      },
      orderBy: { updatedAt: 'asc' },
      take: 500,
      include: {
        lesson: { select: { id: true, title: true, type: true, course: { select: { id: true, title: true } } } },
        enrollment: {
          select: {
            id: true,
            employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
          },
        },
      },
    });
  }

  async proofFile(orgId: string, progressId: string) {
    const p = await this.prisma.lessonProgress.findFirst({ where: { id: progressId, orgId } });
    if (!p?.proofFileKey) throw new NotFoundException('No file uploaded');
    // Keys are always written by this module under orgs/<orgId>/learning/.
    if (!p.proofFileKey.startsWith(`orgs/${orgId}/learning/`)) throw new NotFoundException('No file uploaded');
    const buffer = await this.storage.getBuffer(p.proofFileKey);
    return { buffer, key: p.proofFileKey };
  }

  async reviewProof(user: any, progressId: string, dto: ReviewProofDto) {
    const p = await this.prisma.lessonProgress.findFirst({
      where: { id: progressId, orgId: user.orgId },
      include: {
        lesson: { select: { title: true, courseId: true, completionRule: true } },
        enrollment: { select: { employee: { select: { userId: true } } } },
      },
    });
    if (!p) throw new NotFoundException('Submission not found');
    if (p.status !== 'PENDING_APPROVAL') throw new BadRequestException('This submission was already reviewed');
    if (p.lesson.completionRule !== 'SELF_REPORT_WITH_PROOF') throw new BadRequestException('Grade assignments from the Assignments tab');
    await this.prisma.lessonProgress.update({
      where: { id: progressId },
      data: {
        status: dto.approve ? 'COMPLETED' : 'REJECTED',
        completedAt: dto.approve ? new Date() : null,
        approvedById: user.id,
        reviewedAt: new Date(),
        reviewNote: dto.note ?? null,
      },
    });
    await this.progress.recompute(this.prisma, p.enrollmentId);
    const recipient = p.enrollment.employee.userId;
    if (recipient) {
      this.notifications
        .createNotification({
          orgId: user.orgId,
          recipientId: recipient,
          senderId: user.id,
          title: dto.approve ? 'Proof approved' : 'Proof needs another look',
          message: dto.approve
            ? `Your proof for "${p.lesson.title}" was approved.`
            : `Your proof for "${p.lesson.title}" was not approved${dto.note ? `: ${dto.note}` : '.'}`,
          type: 'LEARNING',
        })
        .catch(() => {});
    }
    return { id: progressId, approved: dto.approve };
  }

  // ── Grading: assignments ─────────────────────────────────────────────────

  listSubmissions(orgId: string, status: 'SUBMITTED' | 'PASSED' | 'NEEDS_REVISION' = 'SUBMITTED') {
    return this.prisma.assignmentSubmission.findMany({
      where: { orgId, status },
      orderBy: { createdAt: status === 'SUBMITTED' ? 'asc' : 'desc' },
      take: 500,
      select: {
        id: true, attempt: true, status: true, score: true, createdAt: true, gradedAt: true,
        fileName: true, url: true,
        lesson: { select: { id: true, title: true, maxScore: true, passScore: true, course: { select: { id: true, title: true } } } },
        enrollment: {
          select: { id: true, employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
        },
      },
    });
  }

  /** One submission with the instructions and every attempt of the same person on the same assignment. */
  async getSubmission(orgId: string, id: string) {
    const s = await this.prisma.assignmentSubmission.findFirst({
      where: { id, orgId },
      include: {
        lesson: {
          select: { id: true, title: true, content: true, url: true, maxScore: true, passScore: true, course: { select: { id: true, title: true } } },
        },
        enrollment: {
          select: { id: true, employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } } },
        },
      },
    });
    if (!s) throw new NotFoundException('Submission not found');
    const attempts = await this.prisma.assignmentSubmission.findMany({
      where: { orgId, enrollmentId: s.enrollmentId, lessonId: s.lessonId },
      orderBy: { attempt: 'asc' },
      select: {
        id: true, attempt: true, text: true, url: true, fileName: true, status: true, score: true,
        feedback: true, gradedAt: true, createdAt: true,
      },
    });
    const { fileKey, ...rest } = s;
    return { ...rest, hasFile: !!fileKey, attempts };
  }

  async submissionFile(orgId: string, id: string) {
    const s = await this.prisma.assignmentSubmission.findFirst({ where: { id, orgId } });
    if (!s?.fileKey || !s.fileKey.startsWith(`orgs/${orgId}/learning/`)) throw new NotFoundException('No file uploaded');
    return { buffer: await this.storage.getBuffer(s.fileKey), key: s.fileKey, fileName: s.fileName };
  }

  async gradeSubmission(user: any, id: string, dto: GradeSubmissionDto) {
    const s = await this.prisma.assignmentSubmission.findFirst({
      where: { id, orgId: user.orgId },
      include: {
        lesson: { select: { title: true, maxScore: true, passScore: true } },
        enrollment: { select: { employee: { select: { userId: true } } } },
      },
    });
    if (!s) throw new NotFoundException('Submission not found');
    if (s.status !== 'SUBMITTED') throw new BadRequestException('This submission was already graded');
    const { maxScore, passScore } = s.lesson;
    let score: number | null = null;
    if (maxScore != null) {
      if (dto.score == null) throw new BadRequestException(`Enter a score out of ${maxScore}`);
      if (dto.score > maxScore) throw new BadRequestException(`The score cannot be more than ${maxScore}`);
      score = dto.score;
      if (dto.pass && passScore != null && score < passScore) {
        throw new BadRequestException(`A pass needs at least ${passScore} out of ${maxScore}`);
      }
    } else if (dto.score != null) {
      throw new BadRequestException('This assignment is not scored');
    }
    const feedback = dto.feedback?.trim() || null;
    if (!dto.pass && !feedback) throw new BadRequestException('Tell the employee what to change');
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      // Claim it: two trainers grading at once cannot both win.
      const { count } = await tx.assignmentSubmission.updateMany({
        where: { id, status: 'SUBMITTED' },
        data: { status: dto.pass ? 'PASSED' : 'NEEDS_REVISION', score, feedback, gradedById: user.id, gradedAt: now },
      });
      if (count !== 1) throw new BadRequestException('This submission was already graded');
      await tx.lessonProgress.updateMany({
        where: { enrollmentId: s.enrollmentId, lessonId: s.lessonId },
        data: {
          status: dto.pass ? 'COMPLETED' : 'REJECTED',
          completedAt: dto.pass ? now : null,
          approvedById: user.id,
          reviewedAt: now,
          reviewNote: feedback,
        },
      });
    });
    await this.progress.recompute(this.prisma, s.enrollmentId);

    const recipient = s.enrollment.employee.userId;
    if (recipient) {
      const scoreText = score != null ? ` (${score}/${maxScore})` : '';
      this.notifications
        .createNotification({
          orgId: user.orgId,
          recipientId: recipient,
          senderId: user.id,
          title: dto.pass ? 'Assignment passed' : 'Assignment needs changes',
          message: dto.pass
            ? `Your assignment "${s.lesson.title}" was marked as passed${scoreText}.`
            : `Your assignment "${s.lesson.title}" needs changes${scoreText}: ${feedback}`,
          type: 'LEARNING',
          link: '/learning/open',
        })
        .catch(() => {});
    }
    return { id, passed: dto.pass, score };
  }

  async unlockQuiz(user: any, enrollmentId: string, quizId: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { id: enrollmentId, orgId: user.orgId } });
    if (!e) throw new NotFoundException('Enrollment not found');
    const quiz = await this.prisma.quiz.findFirst({ where: { id: quizId, orgId: user.orgId, courseId: e.courseId } });
    if (!quiz) throw new NotFoundException('Quiz not found in this course');
    await this.prisma.quizUnlock.upsert({
      where: { quizId_enrollmentId: { quizId, enrollmentId } },
      create: { orgId: user.orgId, quizId, enrollmentId, unlockedById: user.id },
      update: {},
    });
    return { unlocked: true };
  }

  /** Give one more attempt by deleting the newest submitted, failed attempt. */
  async resetAttempts(orgId: string, enrollmentId: string, quizId: string) {
    const e = await this.prisma.enrollment.findFirst({ where: { id: enrollmentId, orgId } });
    if (!e) throw new NotFoundException('Enrollment not found');
    const deleted = await this.prisma.quizAttempt.deleteMany({ where: { enrollmentId, quizId, passed: { not: true } } });
    await this.progress.recompute(this.prisma, enrollmentId);
    return { deleted: deleted.count };
  }

  // ── Reports ──────────────────────────────────────────────────────────────

  async reportSummary(orgId: string) {
    const now = new Date();
    const rows = await this.prisma.enrollment.findMany({
      where: { orgId, status: { not: 'REVOKED' }, employee: { status: { notIn: NO_LMS_STATUSES as any } } },
      select: {
        status: true, dueAt: true, progressPct: true, mandatory: true, courseId: true,
        employee: { select: { id: true, department: { select: { id: true, name: true } } } },
      },
    });
    const totals = { enrollments: rows.length, notStarted: 0, inProgress: 0, completed: 0, overdue: 0, avgProgress: 0 };
    const byDept = new Map<string, { id: string | null; name: string; enrollments: number; completed: number; overdue: number; notStarted: number; progressSum: number; employees: Set<string> }>();
    for (const r of rows) {
      const s = effectiveStatus(r, now);
      if (s === 'COMPLETED') totals.completed++;
      else if (s === 'OVERDUE') totals.overdue++;
      else if (s === 'IN_PROGRESS') totals.inProgress++;
      else totals.notStarted++;
      totals.avgProgress += r.progressPct;
      const key = r.employee.department?.id ?? 'none';
      const d = byDept.get(key) ?? {
        id: r.employee.department?.id ?? null, name: r.employee.department?.name ?? 'No department',
        enrollments: 0, completed: 0, overdue: 0, notStarted: 0, progressSum: 0, employees: new Set<string>(),
      };
      d.enrollments++;
      d.progressSum += r.progressPct;
      d.employees.add(r.employee.id);
      if (s === 'COMPLETED') d.completed++;
      if (s === 'OVERDUE') d.overdue++;
      if (s === 'NOT_STARTED') d.notStarted++;
      byDept.set(key, d);
    }
    totals.avgProgress = rows.length ? Math.round(totals.avgProgress / rows.length) : 0;

    const scoresRows = await this.prisma.quizAttempt.groupBy({
      by: ['employeeId', 'quizId'],
      where: { orgId, status: 'SUBMITTED' },
      _max: { scorePct: true },
    });
    const scores = bestScoreAverages(scoresRows);
    const [pendingProofs, pendingAssignments] = await Promise.all([
      this.prisma.lessonProgress.count({ where: { orgId, status: 'PENDING_APPROVAL', lesson: { completionRule: 'SELF_REPORT_WITH_PROOF' } } }),
      this.prisma.assignmentSubmission.count({ where: { orgId, status: 'SUBMITTED' } }),
    ]);

    return {
      totals: { ...totals, avgScore: scores.overall, pendingProofs, pendingAssignments },
      byDepartment: [...byDept.values()]
        .map((d) => ({
          id: d.id, name: d.name, employees: d.employees.size, enrollments: d.enrollments, completed: d.completed,
          overdue: d.overdue, notStarted: d.notStarted,
          completionPct: d.enrollments ? Math.round((d.completed / d.enrollments) * 100) : 0,
          avgProgress: d.enrollments ? Math.round(d.progressSum / d.enrollments) : 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  async reportByEmployee(orgId: string, departmentId?: string, search?: string) {
    const now = new Date();
    const where: Prisma.EmployeeWhereInput = { orgId, status: { notIn: NO_LMS_STATUSES as any } };
    if (departmentId) where.departmentId = departmentId;
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { employeeCode: { contains: search, mode: 'insensitive' } },
      ];
    }
    const emps = await this.prisma.employee.findMany({
      where,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: 2000,
      select: {
        id: true, firstName: true, lastName: true, employeeCode: true,
        department: { select: { name: true } },
        designation: { select: { name: true } },
        enrollments: {
          where: { status: { not: 'REVOKED' } },
          select: { status: true, dueAt: true, progressPct: true },
        },
      },
    });
    const scoreByRows = await this.prisma.quizAttempt.groupBy({
      by: ['employeeId', 'quizId'],
      where: { orgId, status: 'SUBMITTED', employeeId: { in: emps.map((e) => e.id) } },
      _max: { scorePct: true },
    });
    const scoreBy = bestScoreAverages(scoreByRows).byEmployee;
    return emps.map((e) => {
      const st = e.enrollments.map((x) => effectiveStatus(x, now));
      const n = (s: string) => st.filter((x) => x === s).length;
      return {
        id: e.id,
        name: `${e.firstName} ${e.lastName}`,
        employeeCode: e.employeeCode,
        department: e.department?.name ?? null,
        designation: e.designation?.name ?? null,
        assigned: e.enrollments.length,
        completed: n('COMPLETED'),
        inProgress: n('IN_PROGRESS'),
        notStarted: n('NOT_STARTED'),
        overdue: n('OVERDUE'),
        avgProgress: e.enrollments.length ? Math.round(e.enrollments.reduce((s, x) => s + x.progressPct, 0) / e.enrollments.length) : 0,
        avgScore: scoreBy.get(e.id) ?? null,
      };
    });
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  private notifyAssigned(user: any, recipientId: string, courseTitle: string) {
    this.notifications
      .createNotification({
        orgId: user.orgId,
        recipientId,
        senderId: user.id,
        title: 'New course assigned',
        message: `You have been enrolled in "${courseTitle}". Open WEFIK Learning to start.`,
        type: 'LEARNING',
      })
      .catch(() => {});
  }

  private async mustCourse(orgId: string, id: string) {
    const c = await this.prisma.course.findFirst({ where: { id, orgId } });
    if (!c) throw new NotFoundException('Course not found');
    return c;
  }

  private async mustModule(orgId: string, id: string) {
    const m = await this.prisma.courseModule.findFirst({ where: { id, orgId } });
    if (!m) throw new NotFoundException('Module not found');
    return m;
  }

  private async mustQuiz(orgId: string, id: string) {
    const q = await this.prisma.quiz.findFirst({ where: { id, orgId } });
    if (!q) throw new NotFoundException('Quiz not found');
    return q;
  }

  private async mustLessonInCourse(orgId: string, courseId: string, lessonId: string) {
    const l = await this.prisma.lesson.findFirst({ where: { id: lessonId, orgId, courseId } });
    if (!l) throw new BadRequestException('Lesson not found in this course');
    return l;
  }
}
