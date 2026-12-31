import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { KeysService } from './keys.service';
import { isHr, PeopleService, PERSON, text } from './people.service';
import { decrypt, encrypt } from './vault-crypto';

const TOPICS: Record<string, string> = { PAY: 'pay', LEAVE: 'leave', TIME: 'working time', PAPERS: 'documents', CONCERN: 'something private', OTHER: 'something else' };

/** Private questions to HR, answered like a chat. Only the person and HR can read them. */
@Injectable()
export class QuestionsService {
  constructor(private prisma: PrismaService, private people: PeopleService, private keys: KeysService) {}

  /** On which side of this question is the user? HR people ask their own questions as persons. */
  private asHr(user: any, q: { employeeId: string }) { return isHr(user) && q.employeeId !== user.employeeId; }
  private view(user: any, q: any) {
    const hr = this.asHr(user, q), seen = hr ? q.hrSeenAt : q.personSeenAt;
    return { id: q.id, topic: q.topic, solved: q.status === 'SOLVED', lastAt: q.lastAt, createdAt: q.createdAt, person: q.employee, mine: !hr, unread: q.lastFromHr !== hr && (!seen || seen < q.lastAt), waiting: !q.lastFromHr && q.status === 'OPEN' };
  }
  async list(user: any) {
    const rows = await this.prisma.hrQuestion.findMany({ where: { orgId: user.orgId, ...(isHr(user) ? {} : { employeeId: user.employeeId ?? '' }) }, include: { employee: { select: PERSON }, messages: { orderBy: { at: 'desc' }, take: 1 } }, orderBy: [{ status: 'asc' }, { lastAt: 'desc' }], take: 300 });
    const master = await this.keys.master();
    return rows.map((q) => ({ ...this.view(user, q), last: q.messages[0] ? decrypt(master, q.messages[0].id, q.messages[0].box).slice(0, 140) : '' }));
  }
  private async one(user: any, id: string) {
    const q = await this.prisma.hrQuestion.findFirst({ where: { id, orgId: user.orgId, ...(isHr(user) ? {} : { employeeId: user.employeeId ?? '' }) }, include: { employee: { select: { ...PERSON, userId: true } } } });
    if (!q) throw new NotFoundException('This question no longer exists');
    return q;
  }
  async open(user: any, id: string) {
    const q = await this.one(user, id), master = await this.keys.master();
    const messages = await this.prisma.hrMessage.findMany({ where: { questionId: id }, orderBy: { at: 'asc' } });
    await this.prisma.hrQuestion.update({ where: { id }, data: this.asHr(user, q) ? { hrSeenAt: new Date() } : { personSeenAt: new Date() } });
    const { userId: _, ...person } = q.employee;
    return { ...this.view(user, { ...q, employee: person }), messages: messages.map((m) => ({ id: m.id, fromHr: m.fromHr, name: m.name, at: m.at, text: decrypt(master, m.id, m.box) })) };
  }
  private async message(user: any, questionId: string, fromHr: boolean, t: string) {
    const e = await this.prisma.employee.findFirst({ where: { id: user.employeeId ?? '' }, select: { firstName: true, lastName: true } }), id = crypto.randomUUID();
    return { id, questionId, fromHr, name: e ? `${e.firstName} ${e.lastName ?? ''}`.trim() : 'HR', box: encrypt(await this.keys.master(), id, t) };
  }
  async ask(user: any, d: any) {
    const me = await this.people.me(user), t = text(d?.text, 5000);
    if (!me) throw new BadRequestException('Only employees can ask HR');
    if (!TOPICS[d?.topic]) throw new BadRequestException('Choose what it is about');
    if (!t) throw new BadRequestException('Write your question');
    const id = crypto.randomUUID(), m = await this.message(user, id, false, t), now = new Date();
    await this.prisma.$transaction([this.prisma.hrQuestion.create({ data: { id, orgId: user.orgId, employeeId: me.id, topic: d.topic, personSeenAt: now, lastAt: now } }), this.prisma.hrMessage.create({ data: m })]);
    void this.tellHr(user, id, `${m.name} asks about ${TOPICS[d.topic]}`).catch(() => null);
    return { id };
  }
  async write(user: any, id: string, raw: any) {
    const q = await this.one(user, id), t = text(raw, 5000), fromHr = this.asHr(user, q), now = new Date();
    if (!t) throw new BadRequestException('Write something');
    await this.prisma.$transaction([
      this.prisma.hrMessage.create({ data: await this.message(user, id, fromHr, t) }),
      this.prisma.hrQuestion.update({ where: { id }, data: { lastAt: now, lastFromHr: fromHr, ...(fromHr ? { hrSeenAt: now } : { personSeenAt: now, status: 'OPEN' }) } }),
    ]);
    if (fromHr) void this.people.tell(user.orgId, [q.employee.userId], { title: 'HR answered you', message: `Your question about ${TOPICS[q.topic] ?? 'something'}.`, type: 'QUESTION', link: `/ask?open=${id}` }).catch(() => null);
    else void this.tellHr(user, id, `${q.employee.firstName} wrote again`).catch(() => null);
    return this.open(user, id);
  }
  /** The text stays out of alerts: they show up on locked screens. */
  private async tellHr(user: any, id: string, title: string) {
    await this.people.tell(user.orgId, await this.people.hrUserIds(user.orgId), { title, message: 'Open it to read and answer.', type: 'QUESTION', link: `/ask?open=${id}`, ask: true }, user.id);
  }
  async solve(user: any, id: string, solved: boolean) {
    await this.one(user, id);
    await this.prisma.hrQuestion.update({ where: { id }, data: { status: solved ? 'SOLVED' : 'OPEN' } });
    return { ok: true };
  }
}
