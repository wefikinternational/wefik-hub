import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';

const DAY = 86_400_000;

/** Reminder rules. Exported for the tests. */
export const REMINDER_RULES = {
  /** "Due soon" goes out once, when the due date is this close. */
  dueSoonDays: 3,
  /** Overdue reminders: one when it becomes overdue, then every `overdueEveryDays`, at most `maxOverdue` in all. */
  overdueEveryDays: 7,
  maxOverdue: 4,
};

/** Employees who cannot sign in get no reminders. */
const NO_REMINDER_STATUSES = ['EXITED', 'SEPARATED', 'INACTIVE'];

export type ReminderState = {
  status: string;
  dueAt: Date | null;
  reminderDueAt: Date | null;
  dueSoonRemindedAt: Date | null;
  overdueReminders: number;
  lastOverdueRemindAt: Date | null;
};

export type ReminderKind = 'DUE_SOON' | 'OVERDUE';

/**
 * Which reminder (if any) an enrollment needs now. Pure: no I/O.
 * Reminder state belongs to one due date: when HR moves the due date, it starts over.
 */
export function nextReminder(e: ReminderState, now: Date, rules = REMINDER_RULES): ReminderKind | null {
  if (!e.dueAt || (e.status !== 'NOT_STARTED' && e.status !== 'IN_PROGRESS')) return null;
  const fresh = !e.reminderDueAt || e.reminderDueAt.getTime() !== e.dueAt.getTime();
  const dueSoonSent = fresh ? null : e.dueSoonRemindedAt;
  const overdueSent = fresh ? 0 : e.overdueReminders;
  const lastOverdue = fresh ? null : e.lastOverdueRemindAt;

  const msLeft = e.dueAt.getTime() - now.getTime();
  if (msLeft > 0) {
    return msLeft <= rules.dueSoonDays * DAY && !dueSoonSent ? 'DUE_SOON' : null;
  }
  if (overdueSent >= rules.maxOverdue) return null;
  // An hour of slack so a daily job running a little early still sends the weekly reminder.
  if (lastOverdue && now.getTime() - lastOverdue.getTime() < rules.overdueEveryDays * DAY - 3_600_000) return null;
  return 'OVERDUE';
}

/** Whole days until (positive) or since (negative) the due date, rounded up: "in 2 days". */
export function daysUntil(dueAt: Date, now: Date) {
  return Math.ceil((dueAt.getTime() - now.getTime()) / DAY);
}

const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: process.env.TZ || 'Asia/Kolkata' });

type Candidate = ReminderState & {
  id: string;
  orgId: string;
  mandatory: boolean;
  progressPct: number;
  course: { title: string };
  org: { name: string; logoUrl: string | null };
  employee: {
    firstName: string; lastName: string | null; userId: string | null; user: { email: string } | null;
    reportsTo: { userId: string | null; firstName: string; user: { email: string } | null } | null;
  };
};

const lmsUrl = () => (process.env.LMS_URL || 'http://localhost:3002').replace(/\/$/, '');
const hrUrl = () => (process.env.FRONTEND_URL || 'http://localhost:3001').replace(/\/$/, '');

/**
 * Due-soon and overdue reminders for course enrollments: in-app notifications, plus the same
 * text by email when emails are on (EmailService.enabled).
 * Runs daily: from the in-process timer, or from cron-job.org via POST /jobs/learning-reminders
 * when CRON_MODE=http. Safe to run more than once a day: each reminder is claimed with a
 * conditional update before it is sent, so two runs never send the same one.
 */
@Injectable()
export class LearningRemindersService {
  private readonly logger = new Logger(LearningRemindersService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private email: EmailService,
  ) {}

  /** Email copy of a reminder; only when mail really goes out. Never throws. */
  private async mail(to: string | undefined | null, name: string, subject: string, message: string, link: { url: string; text: string }, org?: { name: string; logoUrl: string | null }) {
    if (!to || !this.email.enabled) return;
    await this.email
      .sendLearningEmail({ to, name, subject, message, actionUrl: link.url, actionText: link.text, companyName: org?.name, logoUrl: org?.logoUrl ?? undefined })
      .catch((err) => this.logger.warn(`Reminder email failed: ${err?.message ?? err}`));
  }

  @Cron('0 9 * * *') // 09:00 server time; only when the in-process scheduler is on
  async scheduled() {
    await this.run().catch((e) => this.logger.error(`Learning reminders failed: ${e?.message ?? e}`, e?.stack));
  }

  async run(now = new Date()) {
    const horizon = new Date(now.getTime() + REMINDER_RULES.dueSoonDays * DAY);
    let sent = 0;
    let cursor: string | undefined;
    for (;;) {
      const batch: Candidate[] = await this.prisma.enrollment.findMany({
        where: {
          status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
          dueAt: { not: null, lte: horizon },
          course: { status: 'PUBLISHED' },
          employee: { userId: { not: null }, status: { notIn: NO_REMINDER_STATUSES as any } },
        },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        select: {
          id: true, orgId: true, status: true, dueAt: true, mandatory: true, progressPct: true,
          reminderDueAt: true, dueSoonRemindedAt: true, overdueReminders: true, lastOverdueRemindAt: true,
          course: { select: { title: true } },
          org: { select: { name: true, logoUrl: true } },
          employee: {
            select: {
              firstName: true, lastName: true, userId: true, user: { select: { email: true } },
              reportsTo: { select: { userId: true, firstName: true, user: { select: { email: true } } } },
            },
          },
        },
      });
      for (const e of batch) {
        const kind = nextReminder(e, now);
        if (kind && (await this.claim(e, kind, now))) {
          await this.send(e, kind, now);
          sent++;
        }
      }
      if (batch.length < 500) break;
      cursor = batch[batch.length - 1].id;
    }
    if (sent) this.logger.log(`Learning reminders sent: ${sent}`);
    return { sent };
  }

  /** HR "send reminder now": notifies the employee straight away; does not change the automatic schedule. */
  async remindNow(orgId: string, enrollmentId: string) {
    const e = await this.prisma.enrollment.findFirst({
      where: { id: enrollmentId, orgId },
      select: {
        status: true, dueAt: true, orgId: true, progressPct: true,
        course: { select: { title: true } },
        org: { select: { name: true, logoUrl: true } },
        employee: { select: { userId: true, status: true, firstName: true, user: { select: { email: true } } } },
      },
    });
    if (!e) throw new NotFoundException('Enrollment not found');
    if (e.status !== 'NOT_STARTED' && e.status !== 'IN_PROGRESS') throw new BadRequestException('Only unfinished enrollments can be reminded');
    if (!e.employee.userId || NO_REMINDER_STATUSES.includes(String(e.employee.status))) {
      throw new BadRequestException('This employee has no active login');
    }
    const now = new Date();
    const due = e.dueAt ? (e.dueAt <= now ? ` It was due on ${fmtDate(e.dueAt)}.` : ` It is due on ${fmtDate(e.dueAt)}.`) : '';
    const message = `Please continue "${e.course.title}" (${e.progressPct}% done).${due}`;
    await this.notifications.createNotification({
      orgId: e.orgId,
      recipientId: e.employee.userId,
      title: 'Reminder: finish your course',
      message,
      type: 'LEARNING',
      link: '/learning/open',
    });
    await this.mail(e.employee.user?.email, e.employee.firstName, 'Reminder: finish your course', message, { url: lmsUrl(), text: 'Open WEFIK Learning' }, e.org);
    return { sent: true, emailed: this.email.enabled && !!e.employee.user?.email };
  }

  /** Records the reminder only if nobody else has (another run, another server). */
  private async claim(e: Candidate, kind: ReminderKind, now: Date) {
    const fresh = !e.reminderDueAt || e.reminderDueAt.getTime() !== e.dueAt!.getTime();
    const base = { reminderDueAt: e.dueAt };
    const data =
      kind === 'DUE_SOON'
        ? { ...base, dueSoonRemindedAt: now, ...(fresh ? { overdueReminders: 0, lastOverdueRemindAt: null } : {}) }
        : {
            ...base,
            overdueReminders: (fresh ? 0 : e.overdueReminders) + 1,
            lastOverdueRemindAt: now,
            ...(fresh ? { dueSoonRemindedAt: null } : {}),
          };
    const { count } = await this.prisma.enrollment.updateMany({
      where: {
        id: e.id,
        dueAt: e.dueAt,
        reminderDueAt: e.reminderDueAt,
        dueSoonRemindedAt: e.dueSoonRemindedAt,
        overdueReminders: e.overdueReminders,
        status: { in: ['NOT_STARTED', 'IN_PROGRESS'] },
      },
      data,
    });
    return count === 1;
  }

  private async send(e: Candidate, kind: ReminderKind, now: Date) {
    const title = e.course.title;
    const due = fmtDate(e.dueAt!);
    const notify = (recipientId: string, t: string, message: string, link?: string) =>
      this.notifications
        .createNotification({ orgId: e.orgId, recipientId, title: t, message, type: 'LEARNING', link })
        .catch((err) => this.logger.warn(`Reminder notification failed for enrollment ${e.id}: ${err?.message ?? err}`));

    const learner = (t: string, message: string) =>
      Promise.all([
        notify(e.employee.userId!, t, message, '/learning/open'),
        this.mail(e.employee.user?.email, e.employee.firstName, t, message, { url: lmsUrl(), text: 'Open WEFIK Learning' }, e.org),
      ]);

    if (kind === 'DUE_SOON') {
      const d = daysUntil(e.dueAt!, now);
      const when = d <= 1 ? 'tomorrow' : `in ${d} days`;
      await learner('Course due soon', `"${title}" is due ${when} (${due}). You are ${e.progressPct}% done.`);
      return;
    }
    await learner('Course overdue', `"${title}" was due on ${due} and is not finished yet (${e.progressPct}% done). Please complete it soon.`);
    // The manager hears about it once per due date: on the first overdue reminder of a required course.
    const firstOverdue = !e.reminderDueAt || e.reminderDueAt.getTime() !== e.dueAt!.getTime() || e.overdueReminders === 0;
    const managerId = e.employee.reportsTo?.userId;
    if (firstOverdue && e.mandatory && managerId && managerId !== e.employee.userId) {
      const name = `${e.employee.firstName} ${e.employee.lastName ?? ''}`.trim();
      const message = `${name} has not finished the required course "${title}" (due ${due}, ${e.progressPct}% done).`;
      await notify(managerId, 'Team member overdue on a course', message);
      await this.mail(e.employee.reportsTo?.user?.email, e.employee.reportsTo!.firstName, 'Team member overdue on a course', message, { url: `${hrUrl()}/dashboard`, text: 'Open WefikHR' }, e.org);
    }
  }
}
