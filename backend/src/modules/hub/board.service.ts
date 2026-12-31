import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { dayKey } from '../../common/work-calendar';
import { todayDate } from '../attendance/clock/clock.service';
import { PERSON, WORKING } from './people.service';

type Line = { id: string; at: Date; kind: string; person: any; text: string; link: string };
const TOPICS: Record<string, string> = { PAY: 'pay', LEAVE: 'leave', TIME: 'working time', PAPERS: 'documents', CONCERN: 'something private', OTHER: 'something else' };
const hours = (m: number | null) => `${Math.floor((m ?? 0) / 60)} h ${(m ?? 0) % 60} min`;
const days = (n: number) => (n === 0.5 ? 'half a day' : n === 1 ? 'a day' : `${n} days`);
const rupees = (n: unknown) => `₹${Number(n).toLocaleString('en-IN')}`;

/** What HR and admin see on Home besides the clock board: what happened today, and what still waits for them. */
@Injectable()
export class BoardService {
  constructor(private prisma: PrismaService) {}

  async today(orgId: string) {
    const date = todayDate(), since = new Date(`${dayKey(date)}T00:00:00+05:30`), p = { employee: { select: PERSON } }, fresh = { createdAt: { gte: since } };
    const [days_, users, leave, asks, fixes, claims, questions, friends, joined, waiting, rewards, steps] = await Promise.all([
      this.prisma.attendance.findMany({ where: { orgId, date, checkIn: { not: null } }, select: { id: true, checkIn: true, checkOut: true, pausedAt: true, lateMark: true, totalMinutes: true, workingFrom: true, ...p } }),
      this.prisma.user.findMany({ where: { orgId, lastLoginAt: { gte: since }, employee: { isNot: null } }, select: { id: true, lastLoginAt: true, ...p } }),
      this.prisma.leaveRequest.findMany({ where: { orgId, ...fresh }, select: { id: true, createdAt: true, days: true, leaveType: true, reason: true, ...p } }),
      this.prisma.clockPermit.findMany({ where: { orgId, ...fresh }, select: { id: true, createdAt: true, employeeId: true, kind: true, status: true } }),
      this.prisma.regularizationRequest.findMany({ where: { orgId, ...fresh }, select: { id: true, createdAt: true, employeeId: true } }),
      this.prisma.expenseRequest.findMany({ where: { orgId, ...fresh }, select: { id: true, createdAt: true, amount: true, ...p } }),
      this.prisma.hrQuestion.findMany({ where: { orgId, lastFromHr: false, lastAt: { gte: since } }, select: { id: true, lastAt: true, topic: true, ...p } }),
      this.prisma.referral.findMany({ where: { orgId, ...fresh }, select: { id: true, createdAt: true, jobTitle: true, ...p } }),
      this.prisma.employee.findMany({ where: { orgId, ...WORKING, joiningDate: date }, select: PERSON }),
      this.prisma.expenseRequest.findMany({ where: { orgId, status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 50, select: { id: true, amount: true, description: true, date: true, category: { select: { name: true } }, ...p } }),
      this.prisma.referral.findMany({ where: { orgId, hiredAt: { not: null }, paidAt: null, amount: { gt: 0 } }, select: { id: true, amount: true, firstName: true, ...p } }),
      this.prisma.onboardItem.findMany({ where: { orgId, who: 'HR', doneAt: null, dueOn: { lte: date }, employee: WORKING }, orderBy: { dueOn: 'asc' }, take: 20, select: { id: true, title: true, ...p } }),
    ]);
    const who = new Map((await this.prisma.employee.findMany({ where: { orgId, id: { in: [...asks, ...fixes].map((x) => x.employeeId) } }, select: PERSON })).map((e) => [e.id, e]));
    const line = (id: string, at: Date, kind: string, person: any, text: string, link: string): Line => ({ id: `${kind}-${id}`, at, kind, person, text, link });
    const day = '/attendance?view=today';
    const feed: Line[] = [
      ...days_.flatMap((a) => [
        line(a.id, a.checkIn!, 'IN', a.employee, `started work${a.lateMark ? ', late' : ''}${a.workingFrom && a.workingFrom !== 'Office' ? `, from ${a.workingFrom.toLowerCase()}` : ''}`, day),
        ...(a.checkOut ? [line(a.id, a.checkOut, 'OUT', a.employee, `is done for today, ${hours(a.totalMinutes)}`, day)] : a.pausedAt ? [line(a.id, a.pausedAt, 'BREAK', a.employee, 'is on a break', day)] : []),
      ]),
      ...users.map((u) => line(u.id, u.lastLoginAt!, 'SIGNIN', u.employee, 'signed in', `/employees/${u.employee!.id}`)),
      ...leave.filter((l) => l.leaveType !== 'OPTIONAL_HOLIDAY').map((l) => line(l.id, l.createdAt, 'LEAVE', l.employee, `asked for ${days(l.days)} off`, '/leaves/all-requests')),
      ...leave.filter((l) => l.leaveType === 'OPTIONAL_HOLIDAY').map((l) => line(l.id, l.createdAt, 'HOLIDAY', l.employee, `chose ${l.reason ?? 'an optional holiday'}`, '/leaves/calendar')),
      ...asks.map((x) => line(x.id, x.createdAt, 'ASK', who.get(x.employeeId), x.kind === 'CODE' ? 'asked for a code to start' : 'asked to start work', day)),
      ...fixes.map((x) => line(x.id, x.createdAt, 'FIX', who.get(x.employeeId), 'asked to fix their time', '/dashboard')),
      ...claims.map((x) => line(x.id, x.createdAt, 'EXPENSE', x.employee, `claimed ${rupees(x.amount)}`, '/expenses/approvals')),
      // What the question says stays inside the question.
      ...questions.map((q) => line(q.id, q.lastAt, 'QUESTION', q.employee, `asked about ${TOPICS[q.topic] ?? 'something'}`, `/ask?open=${q.id}`)),
      ...friends.map((r) => line(r.id, r.createdAt, 'REFERRAL', r.employee, `recommended somebody for ${r.jobTitle}`, '/jobs/candidates')),
      ...joined.map((e) => line(e.id, since, 'JOINED', e, 'has the first day today', '/first-days')),
    ].filter((l) => l.person).sort((a, b) => +b.at - +a.at).slice(0, 200);
    return {
      feed,
      expenses: waiting.map((x) => ({ id: x.id, amount: Number(x.amount), text: x.description, date: x.date, category: x.category?.name ?? null, person: x.employee })),
      rewards: rewards.map((r) => ({ id: r.id, amount: r.amount, friend: r.firstName, person: r.employee })),
      steps: steps.map((s) => ({ id: s.id, title: s.title, person: s.employee })),
    };
  }
}
