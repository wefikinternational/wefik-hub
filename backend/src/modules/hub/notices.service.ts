import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { audienceText, inAudience, Someone } from './audience';
import { BoxService, HubFile, shown, Upload } from './box.service';
import { day, httpLink, isHr, PeopleService, text } from './people.service';
import { cleanPoll, Poll, pollResult } from './rules';
import { todayDate } from '../attendance/clock/clock.service';

const KINDS = ['INFO', 'POLICY', 'HOLIDAY', 'ALERT'];
const plain = ({ id, firstName, lastName, profilePhoto }: any) => ({ id, firstName, lastName, profilePhoto });

@Injectable()
export class NoticesService {
  constructor(private prisma: PrismaService, private people: PeopleService, private box: BoxService, private email: EmailService) {}

  async list(user: any) {
    const hr = isHr(user), me = await this.people.me(user), today = todayDate();
    const rows = await this.prisma.announcement.findMany({ where: { orgId: user.orgId, ...(hr ? {} : { OR: [{ endsOn: null }, { endsOn: { gte: today } }] }) }, include: { votes: true }, orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }], take: 200 });
    const mine = rows.filter((r) => hr || inAudience(r.audience as any, me));
    if (!hr) return mine.map((r) => this.view(r, user, me));
    const names = await this.people.names(user.orgId, mine.map((r) => r.audience as any));
    const staff = await this.prisma.employee.findMany({ where: { orgId: user.orgId, status: { in: ['ACTIVE', 'ON_NOTICE'] as any } }, select: { id: true, employmentType: true, departmentId: true } });
    return mine.map((r) => {
      const to = staff.filter((s) => inAudience(r.audience as any, s));
      return { ...this.view(r, user, me), forMe: inAudience(r.audience as any, me), audience: r.audience ?? { kind: 'ALL', targets: [] }, audienceText: audienceText(r.audience as any, names), ended: !!r.endsOn && r.endsOn < today, readCount: to.filter((s) => r.readBy.includes(s.id)).length, total: to.length };
    }).sort((a, b) => +a.ended - +b.ended);
  }
  private view(r: any, user: any, me: Someone) {
    return { id: r.id, title: r.title, message: r.message, type: r.type, createdAt: r.createdAt, createdBy: r.createdBy, pinned: r.pinned, important: r.important, endsOn: r.endsOn, link: r.link, files: shown(r.files), poll: r.poll ? pollResult(r.poll as Poll, r.votes ?? [], me?.id ?? null) : null, isRead: r.readBy.includes(user.employeeId ?? '') || r.readBy.includes(user.id) };
  }
  /** Only what this person may see; the rest looks as if it did not exist. */
  private async one(user: any, id: string) {
    const r = await this.prisma.announcement.findFirst({ where: { id, orgId: user.orgId }, include: { votes: true } }), me = await this.people.me(user);
    if (!r || (!isHr(user) && (!inAudience(r.audience as any, me) || (r.endsOn && r.endsOn < todayDate())))) throw new NotFoundException('This notice is no longer there');
    return { r, me };
  }

  private fields(d: any) {
    const title = text(d?.title, 150);
    if (!title) throw new BadRequestException('Give the notice a title');
    return { title, message: text(d.message, 10_000), type: KINDS.includes(d.type) ? d.type : 'INFO', pinned: d.pinned === true, important: d.important === true, endsOn: day(d.endsOn), link: httpLink(d.link) };
  }

  async create(user: any, d: any, files: Upload[]) {
    const data = this.fields(d), poll = cleanPoll(d.poll), audience = await this.people.audience(user.orgId, d.audience);
    const saved = await this.box.save(user.orgId, files);
    const by = await this.prisma.employee.findFirst({ where: { id: user.employeeId ?? '', orgId: user.orgId }, select: { firstName: true, lastName: true } });
    const r = await this.prisma.announcement.create({ data: { ...data, orgId: user.orgId, audience, poll: poll ?? undefined, files: saved.length ? saved : undefined, readBy: [user.employeeId || user.id], createdBy: by ? `${by.firstName} ${by.lastName ?? ''}`.trim() : 'WEFIK' } }).catch(async (e) => { await this.box.drop(saved); throw e; });
    // The answer does not wait for alerts and emails.
    void this.announce(user, r, audience).catch(() => null);
    return this.view(r, user, null);
  }
  private async announce(user: any, r: any, audience: any) {
    const people = await this.people.of(user.orgId, audience);
    await this.people.tell(user.orgId, people.map((p) => p.user?.id), { title: r.title, message: (r.message ?? 'Open it to read more.').slice(0, 300), type: 'NOTICE', link: `/notices?open=${r.id}` }, user.id);
    const org = await this.prisma.organization.findUnique({ where: { id: user.orgId }, select: { logoUrl: true, name: true } });
    for (const p of people) {
      const prefs: any = p.user?.emailPreferences ?? {};
      if (!p.user || p.user.id === user.id || String(prefs.announcements) === 'false') continue;
      const to = prefs.preferredEmail === 'PERSONAL' && p.personalEmail ? [p.personalEmail] : prefs.preferredEmail === 'BOTH' ? [p.user.email, p.personalEmail] : [p.user.email];
      for (const email of new Set(to.filter(Boolean) as string[]))
        await this.email.sendAnnouncementEmail({ to: email, title: r.title, content: r.message ?? '', actionUrl: `${process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001'}/notices?open=${r.id}`, logoUrl: org?.logoUrl ?? undefined, companyName: org?.name ?? undefined }).catch(() => null);
    }
  }

  async change(user: any, id: string, d: any) {
    await this.one(user, id);
    const r = await this.prisma.announcement.update({ where: { id }, data: this.fields(d), include: { votes: true } });
    return this.view(r, user, null);
  }
  async remove(user: any, id: string) {
    const { r } = await this.one(user, id);
    await this.prisma.announcement.delete({ where: { id } });
    await this.box.drop(r.files as any);
    return { ok: true };
  }

  async read(user: any, id: string) {
    await this.one(user, id);
    const who = user.employeeId || user.id;
    // In one step in the database: people who read at the same moment must not overwrite each other.
    await this.prisma.$executeRaw`UPDATE "announcements" SET "read_by" = array_append("read_by", ${who}::text) WHERE "id" = ${id} AND NOT (${who}::text = ANY("read_by"))`;
    return { ok: true };
  }
  async vote(user: any, id: string, choice: number) {
    const { r, me } = await this.one(user, id), poll = r.poll as Poll | null;
    if (!me || !inAudience(r.audience as any, me)) throw new BadRequestException('Only the people this notice is for can answer');
    if (!poll || !Number.isInteger(choice) || choice < 0 || choice >= poll.options.length) throw new BadRequestException('Choose one of the answers');
    if (r.endsOn && r.endsOn < todayDate()) throw new BadRequestException('This poll is over');
    await this.prisma.noticeVote.upsert({ where: { noticeId_employeeId: { noticeId: id, employeeId: me.id } }, create: { noticeId: id, employeeId: me.id, choice }, update: { choice } });
    return this.view((await this.one(user, id)).r, user, me);
  }

  async readers(user: any, id: string) {
    const { r } = await this.one(user, id), people = await this.people.of(user.orgId, r.audience);
    const has = (p: any) => r.readBy.includes(p.id) || (p.user && r.readBy.includes(p.user.id));
    return { read: people.filter(has).map(plain), waiting: people.filter((p) => !has(p)).map(plain) };
  }
  async remind(user: any, id: string) {
    const { r } = await this.one(user, id);
    const free = await this.prisma.announcement.updateMany({ where: { id, OR: [{ remindedAt: null }, { remindedAt: { lt: new Date(Date.now() - 3_600_000) } }] }, data: { remindedAt: new Date() } });
    if (!free.count) throw new BadRequestException('You reminded them less than an hour ago');
    const people = (await this.people.of(user.orgId, r.audience)).filter((p) => p.user && !r.readBy.includes(p.id) && !r.readBy.includes(p.user.id));
    await this.people.tell(user.orgId, people.map((p) => p.user!.id), { title: `Please read: ${r.title}`, message: 'HR is waiting for you to read this notice.', type: 'NOTICE', link: `/notices?open=${id}` });
    return { sent: people.length };
  }
  async file(user: any, id: string, fileId: string) {
    const { r } = await this.one(user, id);
    return ((r.files ?? []) as unknown as HubFile[]).find((f) => f.id === fileId);
  }
}
