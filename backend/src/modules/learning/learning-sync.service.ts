import { Injectable, Logger } from '@nestjs/common';
import { AssignmentRule, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NO_LMS_STATUSES, addDays } from './learning.utils';

type EmpForRules = {
  id: string;
  orgId: string;
  status: string;
  departmentId: string | null;
  designationId: string | null;
  designation: { levelId: string | null } | null;
};

type Grant = { ruleId: string; mandatory: boolean; dueInDays: number | null };
/** Enrollments a sync created or reinstated; the employee is told after the transaction commits. */
type Granted = { employeeId: string; courseId: string }[];

/**
 * Rule engine: turns AssignmentRules into Enrollments.
 *
 * - Only touches enrollments with source = RULE. Manual enrollments, and rule
 *   enrollments HR revoked by hand (which become MANUAL + REVOKED), are left alone.
 * - A RULE enrollment that no longer matches any active rule is revoked unless it
 *   is already COMPLETED; if it matches again later it is reinstated with its progress.
 * - Exited / separated employees: every unfinished enrollment is revoked.
 * - Only PUBLISHED courses are granted.
 */
@Injectable()
export class LearningSyncService {
  private readonly logger = new Logger(LearningSyncService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  /** Re-evaluate every employee of an org (rule/course/path changes). */
  async syncOrg(orgId: string) {
    return this.withOrgLock(orgId, async (tx, granted) => {
      const ctx = await this.loadRuleContext(tx, orgId);
      const employees = await tx.employee.findMany({
        where: { orgId },
        select: {
          id: true, orgId: true, status: true, departmentId: true, designationId: true,
          designation: { select: { levelId: true } },
        },
      });
      let created = 0, revoked = 0, reinstated = 0;
      for (const emp of employees) {
        const r = await this.applyToEmployee(tx, emp as EmpForRules, ctx, granted);
        created += r.created; revoked += r.revoked; reinstated += r.reinstated;
      }
      return { employees: employees.length, created, revoked, reinstated };
    });
  }

  /** Re-evaluate one employee (create, job change, exit). Never throws. */
  async syncEmployee(orgId: string, employeeId: string) {
    try {
      return await this.withOrgLock(orgId, async (tx, granted) => {
        const emp = await tx.employee.findFirst({
          where: { id: employeeId, orgId },
          select: {
            id: true, orgId: true, status: true, departmentId: true, designationId: true,
            designation: { select: { levelId: true } },
          },
        });
        if (!emp) return null;
        const ctx = await this.loadRuleContext(tx, orgId);
        return this.applyToEmployee(tx, emp as EmpForRules, ctx, granted);
      });
    } catch (e) {
      this.logger.error(`Learning sync failed for employee ${employeeId}: ${(e as Error).message}`);
      return null;
    }
  }

  /** Fire-and-forget variant for hooks in other modules. */
  syncEmployeeInBackground(orgId: string, employeeId: string) {
    void this.syncEmployee(orgId, employeeId);
  }

  // ───────────────────────────────────────────────────────────────────────

  private async withOrgLock<T>(orgId: string, fn: (tx: Prisma.TransactionClient, granted: Granted) => Promise<T>) {
    const granted: Granted = [];
    const result = await this.prisma.$transaction(
      async (tx) => {
        // One sync per org at a time (2 PM2 instances, concurrent HR edits).
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'learning-sync:' + orgId}))`;
        return fn(tx, granted);
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
    // Only after commit: a rolled-back sync must not notify anyone.
    if (granted.length) void this.notifyGranted(orgId, granted);
    return result;
  }

  /** Tell employees about courses a rule gave them (manual enrollments notify in learning-admin). Never throws. */
  private async notifyGranted(orgId: string, granted: Granted) {
    try {
      const [emps, courses] = await Promise.all([
        this.prisma.employee.findMany({
          where: { orgId, id: { in: [...new Set(granted.map((g) => g.employeeId))] }, userId: { not: null } },
          select: { id: true, userId: true },
        }),
        this.prisma.course.findMany({
          where: { orgId, id: { in: [...new Set(granted.map((g) => g.courseId))] } },
          select: { id: true, title: true },
        }),
      ]);
      const userOf = new Map(emps.map((e) => [e.id, e.userId]));
      const titleOf = new Map(courses.map((c) => [c.id, c.title]));
      for (const g of granted) {
        const recipientId = userOf.get(g.employeeId);
        const title = titleOf.get(g.courseId);
        if (!recipientId || !title) continue;
        await this.notifications
          .createNotification({
            orgId,
            recipientId,
            title: 'New course assigned',
            message: `You have been enrolled in "${title}". Open WEFIK Learning to start.`,
            type: 'LEARNING',
          })
          .catch(() => {});
      }
    } catch (e) {
      this.logger.warn(`Learning notifications failed for org ${orgId}: ${(e as Error).message}`);
    }
  }

  private async loadRuleContext(tx: Prisma.TransactionClient, orgId: string) {
    const rules = await tx.assignmentRule.findMany({ where: { orgId, active: true } });
    const published = await tx.course.findMany({
      where: { orgId, status: 'PUBLISHED' },
      select: { id: true },
    });
    const publishedIds = new Set(published.map((c) => c.id));
    const pathIds = [...new Set(rules.map((r) => r.pathId).filter(Boolean))] as string[];
    const pathCourses = pathIds.length
      ? await tx.learningPathCourse.findMany({
          where: { pathId: { in: pathIds }, path: { active: true, orgId } },
          select: { pathId: true, courseId: true },
        })
      : [];
    const byPath = new Map<string, string[]>();
    for (const pc of pathCourses) {
      byPath.set(pc.pathId, [...(byPath.get(pc.pathId) ?? []), pc.courseId]);
    }
    return { rules, publishedIds, byPath };
  }

  private matches(rule: AssignmentRule, emp: EmpForRules) {
    switch (rule.targetType) {
      case 'ALL': return true;
      case 'DEPARTMENT': return !!rule.targetId && rule.targetId === emp.departmentId;
      case 'DESIGNATION': return !!rule.targetId && rule.targetId === emp.designationId;
      case 'LEVEL': return !!rule.targetId && rule.targetId === emp.designation?.levelId;
      case 'EMPLOYEE': return !!rule.targetId && rule.targetId === emp.id;
      default: return false;
    }
  }

  private async applyToEmployee(
    tx: Prisma.TransactionClient,
    emp: EmpForRules,
    ctx: Awaited<ReturnType<LearningSyncService['loadRuleContext']>>,
    granted: Granted,
  ) {
    const now = new Date();
    let created = 0, revoked = 0, reinstated = 0;

    const existing = await tx.enrollment.findMany({ where: { employeeId: emp.id, orgId: emp.orgId } });
    const byCourse = new Map(existing.map((e) => [e.courseId, e]));

    // Exit: revoke everything unfinished.
    if (NO_LMS_STATUSES.includes(emp.status)) {
      const ids = existing.filter((e) => e.status !== 'COMPLETED' && e.status !== 'REVOKED').map((e) => e.id);
      if (ids.length) {
        await tx.enrollment.updateMany({ where: { id: { in: ids } }, data: { status: 'REVOKED', revokedAt: now } });
      }
      return { created, revoked: ids.length, reinstated };
    }

    // Desired courses from all matching rules.
    const desired = new Map<string, Grant>();
    for (const rule of ctx.rules) {
      if (!this.matches(rule, emp)) continue;
      const courseIds = rule.courseId ? [rule.courseId] : ctx.byPath.get(rule.pathId ?? '') ?? [];
      for (const courseId of courseIds) {
        if (!ctx.publishedIds.has(courseId)) continue;
        const prev = desired.get(courseId);
        // Prefer a mandatory grant, then the shortest deadline.
        if (
          !prev ||
          (rule.mandatory && !prev.mandatory) ||
          (rule.mandatory === prev.mandatory && (rule.dueInDays ?? Infinity) < (prev.dueInDays ?? Infinity))
        ) {
          desired.set(courseId, { ruleId: rule.id, mandatory: rule.mandatory, dueInDays: rule.dueInDays });
        }
      }
    }

    for (const [courseId, g] of desired) {
      const e = byCourse.get(courseId);
      if (!e) {
        await tx.enrollment.create({
          data: {
            orgId: emp.orgId, employeeId: emp.id, courseId, source: 'RULE', ruleId: g.ruleId,
            mandatory: g.mandatory, dueAt: g.dueInDays ? addDays(now, g.dueInDays) : null,
          },
        });
        created++;
        granted.push({ employeeId: emp.id, courseId });
      } else if (e.source === 'RULE') {
        const data: Prisma.EnrollmentUpdateInput = {};
        if (e.status === 'REVOKED') {
          data.status = e.completedAt ? 'COMPLETED' : e.startedAt ? 'IN_PROGRESS' : 'NOT_STARTED';
          data.revokedAt = null;
          if (g.dueInDays && !e.completedAt) data.dueAt = addDays(now, g.dueInDays);
          reinstated++;
          granted.push({ employeeId: emp.id, courseId });
        }
        if (e.ruleId !== g.ruleId) data.rule = { connect: { id: g.ruleId } };
        if (e.mandatory !== g.mandatory) data.mandatory = g.mandatory;
        if (Object.keys(data).length) await tx.enrollment.update({ where: { id: e.id }, data });
      }
      // MANUAL enrollments: HR owns them; leave as they are.
    }

    // RULE enrollments that no longer match anything.
    const stale = existing.filter(
      (e) => e.source === 'RULE' && !desired.has(e.courseId) && e.status !== 'COMPLETED' && e.status !== 'REVOKED',
    );
    if (stale.length) {
      await tx.enrollment.updateMany({
        where: { id: { in: stale.map((e) => e.id) } },
        data: { status: 'REVOKED', revokedAt: now },
      });
      revoked = stale.length;
    }

    return { created, revoked, reinstated };
  }
}
