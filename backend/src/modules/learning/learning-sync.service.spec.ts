import { describe, it, expect, beforeEach } from '@jest/globals';
import { LearningSyncService } from './learning-sync.service';

/**
 * Rule engine tests with an in-memory transaction (no database).
 * They drive LearningSyncService.syncEmployee through a fake PrismaService whose
 * $transaction hands the callback a tx that reads/writes plain arrays.
 */

type Row = Record<string, any>;
const ORG = 'org1';

function makeDb(seed: { rules?: Row[]; courses?: Row[]; pathCourses?: Row[]; enrollments?: Row[]; employee: Row }) {
  const db = {
    rules: seed.rules ?? [],
    courses: seed.courses ?? [],
    pathCourses: seed.pathCourses ?? [],
    enrollments: (seed.enrollments ?? []).map((e) => ({ ...e })),
    employee: seed.employee,
  };
  let nextId = 1;
  const inIds = (where: any) => (e: Row) => where.id.in.includes(e.id);
  const tx: any = {
    $executeRaw: async () => 0,
    employee: { findFirst: async () => db.employee },
    assignmentRule: { findMany: async () => db.rules.filter((r) => r.active !== false) },
    course: { findMany: async ({ where }: any) => db.courses.filter((c) => !where.status || c.status === where.status) },
    learningPathCourse: {
      findMany: async ({ where }: any) => db.pathCourses.filter((pc) => where.pathId.in.includes(pc.pathId)),
    },
    enrollment: {
      findMany: async ({ where }: any) => db.enrollments.filter((e) => e.employeeId === where.employeeId),
      create: async ({ data }: any) => {
        const row = { id: `new${nextId++}`, status: 'NOT_STARTED', completedAt: null, startedAt: null, ...data };
        db.enrollments.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = db.enrollments.find((e) => e.id === where.id)!;
        const { rule, ...rest } = data;
        Object.assign(row, rest, rule ? { ruleId: rule.connect.id } : {});
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        const rows = db.enrollments.filter(inIds(where));
        rows.forEach((r) => Object.assign(r, data));
        return { count: rows.length };
      },
    },
  };
  const prisma: any = {
    $transaction: async (fn: any) => fn(tx),
    // used only by notifyGranted (after commit)
    employee: { findMany: async () => [] },
    course: { findMany: async () => [] },
  };
  const notifications: any = { createNotification: async () => ({}) };
  return { db, service: new LearningSyncService(prisma, notifications) };
}

const emp = (over: Row = {}) => ({
  id: 'e1', orgId: ORG, status: 'ACTIVE', departmentId: 'dSales', designationId: 'desAE',
  designation: { levelId: 'L2' }, ...over,
});
const rule = (over: Row) => ({ id: 'r?', orgId: ORG, active: true, mandatory: false, dueInDays: null, courseId: null, pathId: null, targetId: null, ...over });
const course = (id: string, status = 'PUBLISHED') => ({ id, orgId: ORG, status });
const byCourse = (db: any) => new Map(db.enrollments.map((e: Row) => [e.courseId, e]));

describe('LearningSyncService rule engine', () => {
  let now: number;
  beforeEach(() => { now = Date.now(); });

  it('matches ALL, DEPARTMENT, DESIGNATION, LEVEL and EMPLOYEE targets', async () => {
    const { db, service } = makeDb({
      employee: emp(),
      courses: ['cAll', 'cDept', 'cDes', 'cLvl', 'cEmp', 'cOther'].map((c) => course(c)),
      rules: [
        rule({ id: 'r1', targetType: 'ALL', courseId: 'cAll' }),
        rule({ id: 'r2', targetType: 'DEPARTMENT', targetId: 'dSales', courseId: 'cDept' }),
        rule({ id: 'r3', targetType: 'DESIGNATION', targetId: 'desAE', courseId: 'cDes' }),
        rule({ id: 'r4', targetType: 'LEVEL', targetId: 'L2', courseId: 'cLvl' }),
        rule({ id: 'r5', targetType: 'EMPLOYEE', targetId: 'e1', courseId: 'cEmp' }),
        rule({ id: 'r6', targetType: 'DEPARTMENT', targetId: 'dHR', courseId: 'cOther' }),
        rule({ id: 'r7', targetType: 'DEPARTMENT', targetId: null, courseId: 'cOther' }),
      ],
    });
    const r = await service.syncEmployee(ORG, 'e1');
    expect(r).toEqual({ created: 5, revoked: 0, reinstated: 0 });
    expect([...byCourse(db).keys()].sort()).toEqual(['cAll', 'cDept', 'cDes', 'cEmp', 'cLvl']);
    expect(db.enrollments.every((e) => e.source === 'RULE')).toBe(true);
  });

  it('LEVEL does not match an employee without a designation', async () => {
    const { db, service } = makeDb({
      employee: emp({ designationId: null, designation: null }),
      courses: [course('c1')],
      rules: [rule({ id: 'r1', targetType: 'LEVEL', targetId: 'L2', courseId: 'c1' })],
    });
    await service.syncEmployee(ORG, 'e1');
    expect(db.enrollments).toHaveLength(0);
  });

  it('grants only PUBLISHED courses, and expands paths', async () => {
    const { db, service } = makeDb({
      employee: emp(),
      courses: [course('c1'), course('c2', 'DRAFT'), course('c3')],
      pathCourses: [{ pathId: 'p1', courseId: 'c2' }, { pathId: 'p1', courseId: 'c3' }],
      rules: [rule({ id: 'r1', targetType: 'ALL', courseId: 'c1' }), rule({ id: 'r2', targetType: 'ALL', pathId: 'p1' })],
    });
    await service.syncEmployee(ORG, 'e1');
    expect([...byCourse(db).keys()].sort()).toEqual(['c1', 'c3']);
  });

  it('prefers a mandatory grant, then the shortest deadline', async () => {
    const { db, service } = makeDb({
      employee: emp(),
      courses: [course('c1'), course('c2')],
      rules: [
        rule({ id: 'opt', targetType: 'ALL', courseId: 'c1', mandatory: false, dueInDays: 3 }),
        rule({ id: 'mand', targetType: 'ALL', courseId: 'c1', mandatory: true, dueInDays: 30 }),
        rule({ id: 'slow', targetType: 'ALL', courseId: 'c2', mandatory: true, dueInDays: 30 }),
        rule({ id: 'fast', targetType: 'ALL', courseId: 'c2', mandatory: true, dueInDays: 7 }),
      ],
    });
    await service.syncEmployee(ORG, 'e1');
    const m = byCourse(db) as Map<string, Row>;
    expect(m.get('c1')).toMatchObject({ ruleId: 'mand', mandatory: true });
    expect(m.get('c2')).toMatchObject({ ruleId: 'fast', mandatory: true });
    const days = (m.get('c2')!.dueAt.getTime() - now) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it('revokes a RULE enrollment that no longer matches, but keeps COMPLETED and MANUAL ones', async () => {
    const { db, service } = makeDb({
      employee: emp({ departmentId: 'dHR' }), // moved out of Sales
      courses: [course('c1'), course('c2'), course('c3')],
      rules: [rule({ id: 'r1', targetType: 'DEPARTMENT', targetId: 'dSales', courseId: 'c1' })],
      enrollments: [
        { id: 'en1', employeeId: 'e1', orgId: ORG, courseId: 'c1', source: 'RULE', ruleId: 'r1', status: 'IN_PROGRESS', startedAt: new Date() },
        { id: 'en2', employeeId: 'e1', orgId: ORG, courseId: 'c2', source: 'RULE', ruleId: 'r1', status: 'COMPLETED', completedAt: new Date() },
        { id: 'en3', employeeId: 'e1', orgId: ORG, courseId: 'c3', source: 'MANUAL', status: 'NOT_STARTED' },
      ],
    });
    const r = await service.syncEmployee(ORG, 'e1');
    expect(r.revoked).toBe(1);
    const m = byCourse(db) as Map<string, Row>;
    expect(m.get('c1')!.status).toBe('REVOKED');
    expect(m.get('c2')!.status).toBe('COMPLETED');
    expect(m.get('c3')!.status).toBe('NOT_STARTED');
  });

  it('reinstates a revoked RULE enrollment with its progress when it matches again', async () => {
    const { db, service } = makeDb({
      employee: emp(),
      courses: [course('c1')],
      rules: [rule({ id: 'r1', targetType: 'ALL', courseId: 'c1' })],
      enrollments: [
        { id: 'en1', employeeId: 'e1', orgId: ORG, courseId: 'c1', source: 'RULE', ruleId: 'r1', status: 'REVOKED', revokedAt: new Date(), startedAt: new Date(), completedAt: null },
      ],
    });
    const r = await service.syncEmployee(ORG, 'e1');
    expect(r).toEqual({ created: 0, revoked: 0, reinstated: 1 });
    expect(db.enrollments[0]).toMatchObject({ status: 'IN_PROGRESS', revokedAt: null });
  });

  it('never brings back an enrollment HR revoked by hand (MANUAL + REVOKED)', async () => {
    const { db, service } = makeDb({
      employee: emp(),
      courses: [course('c1')],
      rules: [rule({ id: 'r1', targetType: 'ALL', courseId: 'c1' })],
      enrollments: [{ id: 'en1', employeeId: 'e1', orgId: ORG, courseId: 'c1', source: 'MANUAL', status: 'REVOKED' }],
    });
    const r = await service.syncEmployee(ORG, 'e1');
    expect(r).toEqual({ created: 0, revoked: 0, reinstated: 0 });
    expect(db.enrollments).toHaveLength(1);
    expect(db.enrollments[0].status).toBe('REVOKED');
  });

  it('revokes every unfinished enrollment (rule or manual) when the employee exits', async () => {
    const { db, service } = makeDb({
      employee: emp({ status: 'EXITED' }),
      courses: [course('c1'), course('c2'), course('c3')],
      rules: [rule({ id: 'r1', targetType: 'ALL', courseId: 'c1' })],
      enrollments: [
        { id: 'en1', employeeId: 'e1', orgId: ORG, courseId: 'c1', source: 'RULE', status: 'IN_PROGRESS' },
        { id: 'en2', employeeId: 'e1', orgId: ORG, courseId: 'c2', source: 'MANUAL', status: 'NOT_STARTED' },
        { id: 'en3', employeeId: 'e1', orgId: ORG, courseId: 'c3', source: 'RULE', status: 'COMPLETED' },
      ],
    });
    const r = await service.syncEmployee(ORG, 'e1');
    expect(r).toEqual({ created: 0, revoked: 2, reinstated: 0 });
    expect(db.enrollments.map((e) => e.status)).toEqual(['REVOKED', 'REVOKED', 'COMPLETED']);
  });
});
