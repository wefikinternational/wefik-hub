import { describe, it, expect } from '@jest/globals';
import { LearningRemindersService, nextReminder, daysUntil, ReminderState } from './learning-reminders.service';

const DAY = 86_400_000;
const NOW = new Date('2026-12-07T03:30:00Z'); // 09:00 IST
const at = (days: number) => new Date(NOW.getTime() + days * DAY);
const state = (over: Partial<ReminderState> = {}): ReminderState => ({
  status: 'IN_PROGRESS', dueAt: at(2), reminderDueAt: null, dueSoonRemindedAt: null,
  overdueReminders: 0, lastOverdueRemindAt: null, ...over,
});

describe('nextReminder', () => {
  it('sends nothing without a due date, when finished, or when the due date is far away', () => {
    expect(nextReminder(state({ dueAt: null }), NOW)).toBeNull();
    expect(nextReminder(state({ status: 'COMPLETED' }), NOW)).toBeNull();
    expect(nextReminder(state({ status: 'REVOKED' }), NOW)).toBeNull();
    expect(nextReminder(state({ dueAt: at(10) }), NOW)).toBeNull();
  });

  it('sends "due soon" once within 3 days of the due date', () => {
    expect(nextReminder(state({ dueAt: at(3) }), NOW)).toBe('DUE_SOON');
    const due = at(2);
    expect(nextReminder(state({ dueAt: due, reminderDueAt: due, dueSoonRemindedAt: at(-1) }), NOW)).toBeNull();
  });

  it('sends overdue reminders weekly, at most 4', () => {
    const due = at(-1);
    expect(nextReminder(state({ dueAt: due }), NOW)).toBe('OVERDUE');
    expect(nextReminder(state({ dueAt: due, reminderDueAt: due, overdueReminders: 1, lastOverdueRemindAt: at(-1) }), NOW)).toBeNull();
    expect(nextReminder(state({ dueAt: due, reminderDueAt: due, overdueReminders: 1, lastOverdueRemindAt: at(-7) }), NOW)).toBe('OVERDUE');
    // a daily job that runs a little early still counts as a week
    expect(nextReminder(state({ dueAt: due, reminderDueAt: due, overdueReminders: 1, lastOverdueRemindAt: new Date(at(-7).getTime() + 1_800_000) }), NOW)).toBe('OVERDUE');
    expect(nextReminder(state({ dueAt: due, reminderDueAt: due, overdueReminders: 4, lastOverdueRemindAt: at(-30) }), NOW)).toBeNull();
  });

  it('starts over when HR moves the due date', () => {
    const old = at(-20);
    const moved = { reminderDueAt: old, dueSoonRemindedAt: at(-23), overdueReminders: 4, lastOverdueRemindAt: at(-3) };
    expect(nextReminder(state({ ...moved, dueAt: at(1) }), NOW)).toBe('DUE_SOON');
    expect(nextReminder(state({ ...moved, dueAt: at(-1) }), NOW)).toBe('OVERDUE');
  });

  it('daysUntil rounds up', () => {
    expect(daysUntil(at(0.2), NOW)).toBe(1);
    expect(daysUntil(at(2), NOW)).toBe(2);
  });
});

/** In-memory Prisma: findMany returns rows, updateMany applies the claim only if the row still matches. */
function setup(rows: any[], emailOn = false) {
  const sent: any[] = [];
  const mails: any[] = [];
  const matches = (row: any, where: any) =>
    Object.entries(where).every(([k, v]: [string, any]) => {
      if (k === 'status') return v.in.includes(row.status);
      const a = row[k] instanceof Date ? row[k].getTime() : row[k];
      const b = v instanceof Date ? v.getTime() : v;
      return a === b;
    });
  const prisma: any = {
    enrollment: {
      findMany: async () => rows.map((r) => ({ ...r })),
      updateMany: async ({ where, data }: any) => {
        const row = rows.find((r) => matches(r, where));
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
  };
  const notifications: any = { createNotification: async (n: any) => { sent.push(n); return n; } };
  const email: any = { enabled: emailOn, sendLearningEmail: async (m: any) => { mails.push(m); } };
  return { service: new LearningRemindersService(prisma, notifications, email), sent, rows, mails };
}

const row = (over: any = {}) => ({
  id: 'en1', orgId: 'o1', mandatory: true, progressPct: 40, course: { title: 'Safety' },
  org: { name: 'Acme', logoUrl: null },
  employee: {
    firstName: 'Ana', lastName: 'G', userId: 'u-emp', user: { email: 'ana@acme.test' },
    reportsTo: { userId: 'u-mgr', firstName: 'Mo', user: { email: 'mo@acme.test' } },
  },
  ...state(), ...over,
});

describe('LearningRemindersService.run', () => {
  it('sends due-soon once, even when the job runs twice', async () => {
    const { service, sent } = setup([row({ dueAt: at(2) })]);
    expect(await service.run(NOW)).toEqual({ sent: 1 });
    expect(await service.run(NOW)).toEqual({ sent: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ recipientId: 'u-emp', title: 'Course due soon', type: 'LEARNING', link: '/learning/open' });
    expect(sent[0].message).toContain('in 2 days');
  });

  it('tells the manager once, on the first overdue reminder of a required course', async () => {
    const { service, sent, rows } = setup([row({ dueAt: at(-1) })]);
    await service.run(NOW);
    expect(sent.map((n) => n.recipientId)).toEqual(['u-emp', 'u-mgr']);
    expect(rows[0].overdueReminders).toBe(1);
    // a week later: the employee again, not the manager
    await service.run(at(7));
    expect(sent.map((n) => n.recipientId)).toEqual(['u-emp', 'u-mgr', 'u-emp']);
    expect(rows[0].overdueReminders).toBe(2);
  });

  it('does not tell the manager about optional courses', async () => {
    const { service, sent } = setup([row({ dueAt: at(-1), mandatory: false })]);
    await service.run(NOW);
    expect(sent.map((n) => n.recipientId)).toEqual(['u-emp']);
  });

  it('skips a reminder another run already claimed', async () => {
    const { service, sent, rows } = setup([row({ dueAt: at(2) })]);
    // the row changed after it was read (another server sent it first)
    const realFind = (service as any).prisma.enrollment.findMany;
    (service as any).prisma.enrollment.findMany = async () => {
      const read = await realFind();
      rows[0].dueSoonRemindedAt = NOW;
      rows[0].reminderDueAt = rows[0].dueAt;
      return read;
    };
    expect(await service.run(NOW)).toEqual({ sent: 0 });
    expect(sent).toHaveLength(0);
  });

  it('sends no email while emails are off', async () => {
    const { service, mails, sent } = setup([row({ dueAt: at(2) })]);
    await service.run(NOW);
    expect(sent).toHaveLength(1);
    expect(mails).toHaveLength(0);
  });

  it('emails the learner and the manager when emails are on', async () => {
    const { service, mails } = setup([row({ dueAt: at(-1) })], true);
    await service.run(NOW);
    expect(mails.map((m) => [m.to, m.subject])).toEqual([
      ['ana@acme.test', 'Course overdue'],
      ['mo@acme.test', 'Team member overdue on a course'],
    ]);
    expect(mails[0]).toMatchObject({ name: 'Ana', companyName: 'Acme', actionText: 'Open WEFIK Learning' });
  });
});
