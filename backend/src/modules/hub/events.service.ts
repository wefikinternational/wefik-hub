import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { dayKey, isWorkDayKey } from '../../common/work-calendar';
import { todayDate } from '../attendance/clock/clock.service';
import { audienceText, inAudience } from './audience';
import { day, httpLink, isHr, PeopleService, PERSON, text } from './people.service';
import { optionalChoice } from './rules';

const OPTIONAL = 'OPTIONAL_HOLIDAY';
const clock = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** The day is in the address, so that the calendar opens the right month. */
const eventLink = (e: { id: string; startsAt: Date }) => `/calendar?event=${e.id}&on=${e.startsAt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}`;

/** Events, and the one calendar with holidays, events, own leave and birthdays. */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  constructor(private prisma: PrismaService, private people: PeopleService) {}

  async calendar(user: any, fromRaw: string, toRaw: string) {
    const from = day(fromRaw), to = day(toRaw);
    if (!from || !to || to < from || +to - +from > 400 * 86_400_000) throw new BadRequestException('Choose the days to show');
    const orgId = user.orgId, hr = isHr(user), me = await this.people.me(user);
    const year = (from.getUTCFullYear() + to.getUTCFullYear()) >> 1;
    // Events have a time: a day more on both sides covers every time zone; the screen sorts them into days.
    const [holidays, events, leave, staff, org, chosen] = await Promise.all([
      this.prisma.holiday.findMany({ where: { orgId, date: { gte: from, lte: to } }, orderBy: { date: 'asc' } }),
      this.prisma.event.findMany({ where: { orgId, startsAt: { lt: new Date(+to + 2 * 86_400_000) }, OR: [{ startsAt: { gte: new Date(+from - 86_400_000) } }, { endsAt: { gte: new Date(+from - 86_400_000) } }] }, include: { replies: true }, orderBy: { startsAt: 'asc' } }),
      me ? this.prisma.leaveRequest.findMany({ where: { orgId, employeeId: me.id, status: { in: ['APPROVED', 'PENDING'] }, fromDate: { lte: to }, toDate: { gte: from } }, select: { id: true, leaveType: true, fromDate: true, toDate: true, status: true, isHalfDay: true } }) : [],
      this.prisma.employee.findMany({ where: { orgId, status: { in: ['ACTIVE', 'ON_NOTICE'] as any }, dob: { not: null } }, select: { ...PERSON, dob: true } }),
      this.prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { optionalHolidays: true } }),
      me ? this.chosen(this.prisma, me.id, year) : 0,
    ]);
    const names = hr ? await this.people.names(orgId, events.map((e) => e.audience as any)) : null;
    const mine = new Set(leave.filter((l) => l.leaveType === OPTIONAL).map((l) => dayKey(l.fromDate)));
    const birthdays = staff.flatMap((p) => {
      const out: any[] = [];
      for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
        const m = p.dob!.getUTCMonth(), d = p.dob!.getUTCDate(), leap = new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;
        const on = new Date(Date.UTC(y, m, m === 1 && d === 29 && !leap ? 28 : d));
        // The date only: how old somebody is stays with HR.
        if (on >= from && on <= to) out.push({ id: p.id, name: `${p.firstName} ${p.lastName ?? ''}`.trim(), photo: p.profilePhoto, date: dayKey(on) });
      }
      return out;
    }).sort((a, b) => a.date.localeCompare(b.date));
    return {
      holidays: holidays.map((h) => ({ id: h.id, name: h.name, date: dayKey(h.date), optional: h.restricted, chosen: h.restricted && mine.has(dayKey(h.date)) })),
      events: events.filter((e) => hr || inAudience(e.audience as any, me)).map((e) => this.view(e, me?.id, names, inAudience(e.audience as any, me))),
      leave: leave.filter((l) => l.leaveType !== OPTIONAL).map((l) => ({ ...l, fromDate: dayKey(l.fromDate), toDate: dayKey(l.toDate) })),
      birthdays,
      optional: { year, allowed: org.optionalHolidays, chosen, left: Math.max(0, org.optionalHolidays - chosen) },
    };
  }
  private view(e: any, me: string | undefined, names: Map<string, string> | null, forMe = true) {
    const { id, title, text: t, startsAt, endsAt, place, link } = e;
    return { id, title, text: t, startsAt, endsAt, place, link, forMe, coming: (e.replies ?? []).filter((r: any) => r.coming).length, mine: (e.replies ?? []).find((r: any) => r.employeeId === me)?.coming ?? null, ...(names ? { audience: e.audience ?? { kind: 'ALL', targets: [] }, audienceText: audienceText(e.audience, names) } : {}) };
  }

  // ── Events ──
  private async one(user: any, id: string) {
    const e = await this.prisma.event.findFirst({ where: { id, orgId: user.orgId }, include: { replies: true } }), me = await this.people.me(user);
    if (!e || (!isHr(user) && !inAudience(e.audience as any, me))) throw new NotFoundException('This event is no longer there');
    return { e, me };
  }
  private fields(d: any) {
    const title = text(d?.title, 150), startsAt = new Date(d?.startsAt), endsAt = d?.endsAt ? new Date(d.endsAt) : null;
    if (!title) throw new BadRequestException('Give the event a name');
    if (!d?.startsAt || Number.isNaN(+startsAt) || (endsAt && Number.isNaN(+endsAt))) throw new BadRequestException('Choose the day and the time');
    if (endsAt && endsAt <= startsAt) throw new BadRequestException('The end must be after the start');
    if (endsAt && +endsAt - +startsAt > 31 * 86_400_000) throw new BadRequestException('An event can last up to a month');
    return { title, text: text(d.text, 5000), startsAt, endsAt, place: text(d.place, 200), link: httpLink(d.link) };
  }
  async create(user: any, d: any) {
    const data = this.fields(d), audience = await this.people.audience(user.orgId, d.audience);
    if (data.startsAt < new Date()) throw new BadRequestException('This time is already over');
    const e = await this.prisma.event.create({ data: { ...data, audience, orgId: user.orgId, createdBy: user.id } });
    void this.tell(user, e, `New event: ${e.title}`).catch(() => null);
    return this.view(e, undefined, null);
  }
  async change(user: any, id: string, d: any) {
    const { e: old } = await this.one(user, id), data = this.fields(d), audience = await this.people.audience(user.orgId, d.audience ?? old.audience);
    const moved = +data.startsAt !== +old.startsAt || data.place !== old.place;
    const e = await this.prisma.event.update({ where: { id }, data: { ...data, audience, ...(+data.startsAt !== +old.startsAt ? { remindedAt: null } : {}) }, include: { replies: true } });
    if (moved && e.startsAt > new Date()) void this.tell(user, e, `Changed: ${e.title}`).catch(() => null);
    return this.view(e, undefined, null);
  }
  async remove(user: any, id: string) {
    const { e } = await this.one(user, id);
    await this.prisma.event.delete({ where: { id } });
    if (e.startsAt > new Date()) void this.tell(user, e, `Cancelled: ${e.title}`).catch(() => null);
    return { ok: true };
  }
  private async tell(user: any, e: any, title: string) {
    const when = `${e.startsAt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}, ${clock(e.startsAt)}`;
    await this.people.tell(e.orgId, (await this.people.of(e.orgId, e.audience)).map((p) => p.user?.id), { title, message: [when, e.place].filter(Boolean).join(', '), type: 'EVENT', link: eventLink(e) }, user.id);
  }
  async reply(user: any, id: string, coming: boolean) {
    const { e, me } = await this.one(user, id);
    if (!me || !inAudience(e.audience as any, me)) throw new BadRequestException('Only the people this event is for can answer');
    if ((e.endsAt ?? e.startsAt) < new Date()) throw new BadRequestException('This event is over');
    await this.prisma.eventReply.upsert({ where: { eventId_employeeId: { eventId: id, employeeId: me.id } }, create: { eventId: id, employeeId: me.id, coming }, update: { coming } });
    return this.view((await this.one(user, id)).e, me.id, null);
  }
  async replies(user: any, id: string) {
    const { e } = await this.one(user, id), people = await this.people.of(user.orgId, e.audience), said = new Map(e.replies.map((r) => [r.employeeId, r.coming]));
    const pick = (v: boolean | undefined) => people.filter((p) => said.get(p.id) === v).map(({ id: i, firstName, lastName, profilePhoto }) => ({ id: i, firstName, lastName, profilePhoto }));
    return { yes: pick(true), no: pick(false), open: pick(undefined) };
  }

  /** Once per event, within the hour before it starts. */
  @Cron('*/10 * * * *')
  async remind() {
    const soon = await this.prisma.event.findMany({ where: { remindedAt: null, startsAt: { gt: new Date(), lte: new Date(Date.now() + 3_600_000) } }, include: { replies: { where: { coming: false } } } });
    for (const e of soon) {
      const mine = await this.prisma.event.updateMany({ where: { id: e.id, remindedAt: null }, data: { remindedAt: new Date() } });
      if (!mine.count) continue;
      const no = new Set(e.replies.map((r) => r.employeeId));
      const people = (await this.people.of(e.orgId, e.audience)).filter((p) => !no.has(p.id));
      await this.people.tell(e.orgId, people.map((p) => p.user?.id), { title: `Soon: ${e.title}`, message: [`Starts at ${clock(e.startsAt)}`, e.place].filter(Boolean).join(', '), type: 'EVENT', link: eventLink(e) });
      this.logger.log(`Reminded ${people.length} people of an event`);
    }
  }

  // ── Optional holidays: a chosen one is an approved, paid day off, so attendance and pay already know it. ──
  private chosen(db: any, employeeId: string, year: number): Promise<number> {
    return db.leaveRequest.count({ where: { employeeId, leaveType: OPTIONAL, status: 'APPROVED', fromDate: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } } });
  }
  async setAllowed(orgId: string, allowed: number) {
    if (!Number.isInteger(allowed) || allowed < 0 || allowed > 30) throw new BadRequestException('Choose a number from 0 to 30');
    await this.prisma.organization.update({ where: { id: orgId }, data: { optionalHolidays: allowed } });
    return { allowed };
  }
  async choose(user: any, id: string) {
    const me = await this.people.me(user);
    if (!me) throw new BadRequestException('Only employees can choose holidays');
    const [h, org, policy, special] = await Promise.all([this.holiday(user, id), this.prisma.organization.findUniqueOrThrow({ where: { id: user.orgId }, select: { optionalHolidays: true } }), this.prisma.workPolicy.findUnique({ where: { orgId: user.orgId } }), this.prisma.specialWorkingDay.findMany({ where: { orgId: user.orgId }, select: { date: true } })]);
    const date = dayKey(h.date);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'optional:' + me.id}))`;
      const there = await tx.leaveRequest.findFirst({ where: { employeeId: me.id, status: { in: ['APPROVED', 'PENDING'] }, fromDate: { lte: h.date }, toDate: { gte: h.date } }, select: { leaveType: true } });
      if (there?.leaveType === OPTIONAL) return { ok: true };
      if (there) throw new BadRequestException('You already asked for leave on that day');
      const no = optionalChoice({ optional: h.restricted, date, today: dayKey(todayDate()), allowed: org.optionalHolidays, chosen: await this.chosen(tx, me.id, h.date.getUTCFullYear()), isWorkDay: isWorkDayKey(date, policy as any, undefined, new Set(special.map((s) => dayKey(s.date)))) });
      if (no) throw new BadRequestException(no);
      await tx.leaveRequest.create({ data: { employeeId: me.id, orgId: user.orgId, leaveType: OPTIONAL, fromDate: h.date, toDate: h.date, days: 1, status: 'APPROVED', reason: h.name } });
      return { ok: true };
    });
  }
  async giveBack(user: any, id: string) {
    const h = await this.holiday(user, id);
    if (h.date <= todayDate()) throw new BadRequestException('This day is already here');
    await this.prisma.leaveRequest.deleteMany({ where: { employeeId: user.employeeId ?? '', orgId: user.orgId, leaveType: OPTIONAL, fromDate: h.date } });
    return { ok: true };
  }
  private async holiday(user: any, id: string) {
    const h = await this.prisma.holiday.findFirst({ where: { id, orgId: user.orgId } });
    if (!h) throw new NotFoundException('This holiday is no longer there');
    return h;
  }
}
