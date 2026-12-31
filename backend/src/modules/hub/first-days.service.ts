import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { todayDate } from '../attendance/clock/clock.service';
import { httpLink, isHr, PeopleService, PERSON, text, WORKING } from './people.service';

const SUGGESTION = [
  { title: 'Put WEFIK on your phone and switch on alerts', text: 'Open hr.wefik.in on your phone and follow the card on Home.', link: '/dashboard', who: 'PERSON', day: 0 },
  { title: 'Clock in for the first time', text: 'With a live photo, at the start of your day.', link: '/dashboard', who: 'PERSON', day: 0 },
  { title: 'Welcome call with the team', text: null, link: null, who: 'HR', day: 0 },
  { title: 'Hand over laptop, email and logins', text: 'Put the logins into the person’s vault.', link: '/vault', who: 'HR', day: 0 },
  { title: 'Fill in your profile', text: 'Address, emergency contact and bank details.', link: '/profile', who: 'PERSON', day: 1 },
  { title: 'Read the notices', text: null, link: '/notices', who: 'PERSON', day: 1 },
  { title: 'Start your first course', text: null, link: '/learning/open', who: 'PERSON', day: 2 },
  { title: 'Talk about how it is going', text: null, link: null, who: 'HR', day: 7 },
];
/** A page of the portal, or a web address. */
const linkOf = (v: any) => (/^\/(?![/\\])[\w\-/?=&.]*$/.test(String(v ?? '').trim()) ? String(v).trim() : httpLink(v));

/** The list for the first days of a new joiner: HR keeps one, everybody new gets a copy. */
@Injectable()
export class FirstDaysService {
  private readonly logger = new Logger(FirstDaysService.name);
  constructor(private prisma: PrismaService, private people: PeopleService) {}

  async steps(orgId: string) { return { steps: await this.prisma.onboardStep.findMany({ where: { orgId }, orderBy: { sort: 'asc' }, select: { id: true, title: true, text: true, link: true, who: true, day: true } }), suggestion: SUGGESTION }; }
  async setSteps(orgId: string, list: any) {
    if (!Array.isArray(list) || list.length > 50) throw new BadRequestException('Up to 50 steps');
    const data = list.map((s, sort) => {
      const title = text(s?.title, 150), day = Number(s?.day ?? 0);
      if (!title) throw new BadRequestException('Every step needs a name');
      if (!Number.isInteger(day) || day < 0 || day > 180) throw new BadRequestException('The day must be a number from 0 to 180');
      return { orgId, title, text: text(s.text, 1000), link: linkOf(s.link), who: s.who === 'HR' ? 'HR' : 'PERSON', day, sort };
    });
    await this.prisma.$transaction([this.prisma.onboardStep.deleteMany({ where: { orgId } }), this.prisma.onboardStep.createMany({ data })]);
    return this.steps(orgId);
  }

  async start(orgId: string, employeeId: string) {
    const steps = await this.prisma.onboardStep.findMany({ where: { orgId }, orderBy: { sort: 'asc' } });
    if (!steps.length) throw new BadRequestException('First write the list of steps');
    const e = await this.prisma.employee.findFirst({ where: { id: employeeId, orgId, ...WORKING }, select: { id: true, firstName: true, joiningDate: true, userId: true } });
    if (!e) throw new NotFoundException('This person no longer works here');
    if (await this.prisma.onboardItem.count({ where: { employeeId } })) throw new BadRequestException(`${e.firstName} already has the list`);
    // For somebody who joined long ago the days count from today.
    const today = todayDate(), from = Math.abs(+today - +e.joiningDate) < 14 * 86_400_000 ? e.joiningDate : today;
    await this.prisma.$transaction([
      this.prisma.onboardItem.createMany({ data: steps.map((s) => ({ orgId, employeeId, title: s.title, text: s.text, link: s.link, who: s.who, sort: s.sort, dueOn: new Date(+from + s.day * 86_400_000) })) }),
      this.prisma.employee.update({ where: { id: employeeId }, data: { firstDaysAt: new Date() } }),
    ]);
    await this.people.tell(orgId, [e.userId], { title: `Welcome, ${e.firstName}`, message: 'Your list for the first days is on Home.', type: 'FIRST_DAYS', link: '/dashboard' });
    return { ok: true };
  }
  async stop(orgId: string, employeeId: string) {
    await this.prisma.onboardItem.deleteMany({ where: { orgId, employeeId } });
    return { ok: true };
  }
  private view = (i: any) => ({ id: i.id, title: i.title, text: i.text, link: i.link, who: i.who, dueOn: i.dueOn, done: !!i.doneAt });
  async mine(user: any) {
    const items = await this.prisma.onboardItem.findMany({ where: { orgId: user.orgId, employeeId: user.employeeId ?? '' }, orderBy: [{ dueOn: 'asc' }, { sort: 'asc' }] });
    return items.map(this.view);
  }
  async all(orgId: string) {
    const items = await this.prisma.onboardItem.findMany({ where: { orgId, employee: WORKING }, include: { employee: { select: { ...PERSON, joiningDate: true } } }, orderBy: [{ dueOn: 'asc' }, { sort: 'asc' }] });
    const by = new Map<string, any>();
    for (const i of items) { if (!by.has(i.employeeId)) by.set(i.employeeId, { person: i.employee, items: [] }); by.get(i.employeeId).items.push(this.view(i)); }
    return [...by.values()].sort((a, b) => +b.person.joiningDate - +a.person.joiningDate);
  }
  async tick(user: any, id: string, done: boolean) {
    const hr = isHr(user), i = await this.prisma.onboardItem.findFirst({ where: { id, orgId: user.orgId, ...(hr ? {} : { employeeId: user.employeeId ?? '' }) } });
    if (!i) throw new NotFoundException('This step no longer exists');
    if (!hr && i.who === 'HR') throw new ForbiddenException('HR ticks this one');
    return this.view(await this.prisma.onboardItem.update({ where: { id }, data: { doneAt: done ? new Date() : null } }));
  }

  /** Everybody who joined in the last week gets the list, once. */
  @Cron('*/10 * * * *')
  async welcome() {
    const today = todayDate();
    const fresh = await this.prisma.employee.findMany({ where: { firstDaysAt: null, ...WORKING, joiningDate: { gte: new Date(+today - 7 * 86_400_000), lte: today }, org: { onboardSteps: { some: {} } } }, select: { id: true, orgId: true }, take: 50 });
    for (const e of fresh) await this.start(e.orgId, e.id).catch((x) => this.logger.warn(`First days: ${x?.message}`));
  }
}
