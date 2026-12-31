import { BadRequestException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { isHr, PeopleService, text } from './people.service';

const WEBSITE = 'https://www.wefik.in/api/hr/careers';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const FINAL = ['hired', 'rejected', 'withdrawn'];
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
type Ask = { kind: string } & Record<string, any>;

/**
 * Jobs and candidates live on wefik.in, and only there. We ask for them server to server: we make a random word,
 * send it with the question, and wefik.in asks us back whether that word and that very question are ours.
 */
@Injectable()
export class CareersService {
  private readonly logger = new Logger(CareersService.name);
  private readonly words = new Map<string, { sha: string; until: number }>();
  private jobsKept: { at: number; jobs: any[] } | null = null;
  private news: { at: number; n: number } | null = null;
  private lastSync = 0;
  private syncing: Promise<void> | null = null;
  constructor(private prisma: PrismaService, private people: PeopleService) {}

  // ── The line to the website ──
  confirm(word: string) {
    const w = this.words.get(word);
    this.words.delete(word);
    return w && w.until > Date.now() ? { confirmed: true, sha: w.sha } : { confirmed: false };
  }
  private async website(ask: Ask): Promise<any> {
    const body = JSON.stringify(ask), word = crypto.randomBytes(32).toString('hex');
    this.words.set(word, { sha: crypto.createHash('sha256').update(body).digest('hex'), until: Date.now() + 60_000 });
    try {
      const res = await fetch(WEBSITE, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ word, ask: body }), signal: AbortSignal.timeout(45_000) });
      const d: any = await res.json().catch(() => ({}));
      if (res.ok) return d;
      // What the website says about the request itself is meant for the person; the rest is not.
      if (d?.error && [400, 404, 409].includes(res.status)) throw new HttpException(d.error, res.status);
      this.logger.warn(`wefik.in answered ${res.status}`);
      throw new ServiceUnavailableException('The careers page on wefik.in does not answer right now. Try again in a moment');
    } catch (e: any) {
      if (e instanceof HttpException) throw e;
      this.logger.warn(`wefik.in: ${e?.message}`);
      throw new ServiceUnavailableException('The careers page on wefik.in does not answer right now. Try again in a moment');
    } finally { this.words.delete(word); }
  }
  /** The website is WEFIK's; another company on this server has no part in it. */
  private async mustBeWefik(orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
    if (!/^\s*wefik\b/i.test(org?.name ?? '')) throw new NotFoundException('Jobs are not set up for this company');
  }
  private async by(user: any) {
    const e = await this.prisma.employee.findFirst({ where: { id: user.employeeId ?? '' }, select: { firstName: true, lastName: true } });
    return { name: e ? `${e.firstName} ${e.lastName ?? ''}`.trim() : 'WEFIK HR', ...(isHr(user) && user.email ? { email: user.email } : {}) };
  }

  // ── Jobs ──
  private async allJobs() {
    if (!this.jobsKept || this.jobsKept.at < Date.now() - 60_000) this.jobsKept = { at: Date.now(), jobs: (await this.website({ kind: 'jobs' })).jobs ?? [] };
    return this.jobsKept.jobs;
  }
  async jobs(user: any) {
    await this.mustBeWefik(user.orgId);
    const [all, rewards, me] = await Promise.all([this.allJobs(), this.prisma.jobReward.findMany({ where: { orgId: user.orgId } }), this.people.me(user)]);
    const today = new Date().toISOString().slice(0, 10), worth = new Map(rewards.map((r) => [r.slug, r.amount]));
    const list = all.map((j) => ({ ...j, open: j.isOpen !== false && (!j.closesAt || j.closesAt >= today), reward: worth.get(j.slug) || null }));
    return { jobs: isHr(user) ? list : list.filter((j) => j.open), ref: me ? await this.code(me.id) : null, site: 'https://www.wefik.in/careers' };
  }
  private async code(id: string): Promise<string> {
    const read = async () => (await this.prisma.employee.findUniqueOrThrow({ where: { id }, select: { refCode: true } })).refCode;
    for (let i = 0; i < 5; i++) {
      const have = await read();
      if (have) return have;
      const refCode = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
      await this.prisma.employee.updateMany({ where: { id, refCode: null }, data: { refCode } }).catch(() => null);
    }
    throw new ServiceUnavailableException('Your link could not be made. Try again');
  }
  async saveJob(user: any, d: any) {
    await this.mustBeWefik(user.orgId);
    const list = (v: any) => (Array.isArray(v) ? v : []).map((x: any) => String(x ?? '').trim().slice(0, 500)).filter(Boolean).slice(0, 40);
    const job = { ...(d?.slug ? { slug: String(d.slug) } : {}), title: text(d?.title, 120) ?? '', type: d?.type, location: d?.location, description: text(d?.description, 5000) ?? '', responsibilities: list(d?.responsibilities), requirements: list(d?.requirements), closesAt: d?.closesAt ? String(d.closesAt).slice(0, 10) : null, isOpen: d?.isOpen !== false };
    if (job.title.length < 3) throw new BadRequestException('Give the job a title');
    const r = await this.website({ kind: 'job', job, by: await this.by(user) });
    this.jobsKept = null;
    return r;
  }
  async setReward(user: any, slug: string, amount: number) {
    await this.mustBeWefik(user.orgId);
    if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) throw new BadRequestException('Type an amount in rupees');
    const id = { orgId: user.orgId, slug: slug.slice(0, 200) };
    await this.prisma.jobReward.upsert({ where: { orgId_slug: id }, create: { ...id, amount }, update: { amount } });
    return { slug, amount };
  }

  // ── Recommending somebody ──
  async refer(user: any, d: any) {
    await this.mustBeWefik(user.orgId);
    const me = await this.people.me(user);
    if (!me) throw new BadRequestException('Only employees can recommend somebody');
    if (d?.agreed !== true) throw new BadRequestException('First make sure that your friend agreed to share these details');
    if ((await this.prisma.referral.count({ where: { employeeId: me.id, createdAt: { gt: new Date(Date.now() - 86_400_000) } } })) >= 15) throw new HttpException('That is a lot for one day. Go on tomorrow', 429);
    const fields = { fullName: text(d.fullName, 100) ?? '', email: text(d.email, 254)?.toLowerCase() ?? '', phone: text(d.phone, 30) ?? undefined, portfolioUrl: text(d.portfolioUrl, 500) ?? undefined, message: text(d.message, 2000) ?? undefined };
    if (fields.fullName.length < 2 || !/^\S+@\S+\.\S+$/.test(fields.email)) throw new BadRequestException('Type the name and the email of your friend');
    const own = await this.prisma.employee.findUniqueOrThrow({ where: { id: me.id }, select: { email: true, personalEmail: true, firstName: true } });
    if ([own.email, own.personalEmail].some((e) => e?.toLowerCase() === fields.email)) throw new BadRequestException('This is your own email');
    const job = (await this.allJobs()).find((j) => j.slug === d.jobSlug);
    if (!job) throw new NotFoundException('This job is no longer open');
    const { id } = await this.website({ kind: 'refer', jobSlug: job.slug, ref: await this.code(me.id), fields, by: { name: (await this.by(user)).name } });
    await this.prisma.referral.createMany({ data: [{ id, orgId: user.orgId, employeeId: me.id, jobSlug: job.slug, jobTitle: job.title, firstName: fields.fullName.split(/\s+/)[0] }], skipDuplicates: true });
    this.news = null;
    void this.tellHr(user.orgId, own.firstName, job.title, user.id).catch(() => null);
    return { ok: true };
  }
  private async tellHr(orgId: string, who: string, job: string, except?: string) {
    await this.people.tell(orgId, await this.people.hrUserIds(orgId), { title: `${who} recommended somebody`, message: `For the job ${job}. Open Candidates to see more.`, type: 'REFERRAL', link: '/jobs/candidates' }, except);
  }
  async mine(user: any) {
    await this.mustBeWefik(user.orgId);
    if (Date.now() - this.lastSync > 5 * 60_000) await this.sync(user.orgId).catch(() => null);
    return this.prisma.referral.findMany({ where: { orgId: user.orgId, employeeId: user.employeeId ?? '' }, orderBy: { createdAt: 'desc' }, select: { id: true, jobTitle: true, firstName: true, stage: true, amount: true, hiredAt: true, paidAt: true, createdAt: true } });
  }

  // ── Candidates, for HR ──
  async candidates(user: any) {
    await this.mustBeWefik(user.orgId);
    const { apps } = await this.website({ kind: 'board' });
    await this.sync(user.orgId, apps).catch((e) => this.logger.warn(`Referrals: ${e?.message}`));
    const refs = [...new Set((apps as any[]).map((a) => a.ref).filter(Boolean))] as string[];
    const [people, pay] = await Promise.all([
      this.prisma.employee.findMany({ where: { orgId: user.orgId, refCode: { in: refs } }, select: { id: true, refCode: true, firstName: true, lastName: true, email: true, personalEmail: true } }),
      this.prisma.referral.findMany({ where: { orgId: user.orgId }, select: { id: true, amount: true, hiredAt: true, paidAt: true } }),
    ]);
    const who = new Map(people.map((p) => [p.refCode, p])), due = new Map(pay.map((p) => [p.id, p]));
    return (apps as any[]).map(({ ref, ...a }) => {
      const p = ref ? who.get(ref) : null, r = due.get(a.id);
      return { ...a, referredBy: p ? { id: p.id, name: `${p.firstName} ${p.lastName ?? ''}`.trim(), self: [p.email, p.personalEmail].some((e) => e && e.toLowerCase() === a.email?.toLowerCase()) } : null, reward: r?.hiredAt && r.amount ? { amount: r.amount, paidAt: r.paidAt } : null };
    });
  }
  /** How many are new, for the home page: may be a few minutes old and never fails. */
  async fresh(user: any) {
    try {
      await this.mustBeWefik(user.orgId);
      if (!this.news || this.news.at < Date.now() - 5 * 60_000) this.news = { at: Date.now(), n: ((await this.website({ kind: 'board' })).apps as any[]).filter((a) => a.status === 'new' && !a.archived).length };
      return { fresh: this.news.n };
    } catch { this.news = { at: Date.now(), n: this.news?.n ?? 0 }; return { fresh: this.news.n }; }
  }
  async move(user: any, d: any) {
    await this.mustBeWefik(user.orgId);
    const body: any = {};
    for (const k of ['status', 'notes', 'archived', 'reject']) if (d?.[k] !== undefined) body[k] = d[k];
    await this.website({ kind: 'change', id: String(d?.id ?? ''), body, by: await this.by(user) });
    this.news = null;
    if (body.status) await this.sync(user.orgId).catch((e) => this.logger.warn(`Referrals: ${e?.message}`));
    return { ok: true };
  }
  async resume(user: any, id: string) {
    await this.mustBeWefik(user.orgId);
    return this.website({ kind: 'resume', id: String(id ?? ''), by: await this.by(user) });
  }
  async pay(user: any, id: string, paid: boolean) {
    const r = await this.prisma.referral.findFirst({ where: { id: String(id), orgId: user.orgId } });
    if (!r) throw new NotFoundException('This referral no longer exists');
    if (!r.hiredAt || !r.amount) throw new BadRequestException('There is no reward to pay');
    if (r.employeeId === user.employeeId && user.role !== 'ORG_ADMIN') throw new ForbiddenException('Somebody else has to confirm your own reward');
    const done = await this.prisma.referral.updateMany({ where: { id: r.id, paidAt: paid ? null : { not: null } }, data: { paidAt: paid ? new Date() : null, paidBy: paid ? user.id : null } });
    if (paid && done.count) void this.tellPerson(r, 'Your reward is paid', `${rupees(r.amount)} for recommending ${r.firstName ?? 'somebody'}. Thank you!`).catch(() => null);
    return { ok: true };
  }
  private async tellPerson(r: { orgId: string; employeeId: string }, title: string, message: string) {
    const e = await this.prisma.employee.findUnique({ where: { id: r.employeeId }, select: { userId: true } });
    await this.people.tell(r.orgId, [e?.userId], { title, message, type: 'REFERRAL', link: '/jobs/referrals' });
  }

  // ── Keeping up with the website ──
  /** Also catches changes made in the portal of the website, and people who applied through a personal link. */
  private async sync(orgId: string, board?: any[]): Promise<void> {
    if (this.syncing) await this.syncing.catch(() => null);
    this.syncing = this.doSync(orgId, board);
    try { await this.syncing; } finally { this.syncing = null; }
  }
  private async doSync(orgId: string, board?: any[]) {
    const apps: any[] = board ? board.filter((a) => a.ref).map((a) => ({ ...a, firstName: String(a.fullName ?? '').split(/\s+/)[0] })) : (await this.website({ kind: 'referred' })).apps ?? [];
    this.lastSync = Date.now();
    const [people, have, rewards] = await Promise.all([
      this.prisma.employee.findMany({ where: { orgId, refCode: { in: [...new Set(apps.map((a) => a.ref))] as string[] } }, select: { id: true, refCode: true, firstName: true } }),
      this.prisma.referral.findMany({ where: { orgId } }), this.prisma.jobReward.findMany({ where: { orgId } }),
    ]);
    const who = new Map(people.map((p) => [p.refCode, p])), old = new Map(have.map((r) => [r.id, r])), worth = new Map(rewards.map((r) => [r.slug, r.amount]));
    for (const a of apps) {
      const p = who.get(a.ref);
      if (!p) continue;
      let r = old.get(a.id);
      if (!r) {
        r = await this.prisma.referral.upsert({ where: { id: a.id }, update: {}, create: { id: a.id, orgId, employeeId: p.id, jobSlug: a.jobSlug ?? null, jobTitle: a.jobTitle, firstName: a.firstName, createdAt: new Date(a.appliedAt ?? Date.now()) } });
        await this.tellHr(orgId, p.firstName, a.jobTitle);
      }
      if (r.stage === a.status) continue;
      // The reward is fixed on the day of hiring; a paid one stays whatever happens later.
      const money = a.status === 'hired' ? (r.hiredAt ? {} : { hiredAt: new Date(), amount: worth.get(a.jobSlug) || null }) : r.paidAt ? {} : { hiredAt: null, amount: null };
      const mine = await this.prisma.referral.updateMany({ where: { id: r.id, stage: r.stage }, data: { stage: a.status, ...money } });
      if (!mine.count) continue;
      const name = r.firstName ?? 'Your friend', amount = (money as any).amount;
      if (a.status === 'interviewing') await this.tellPerson(r, `${name} has an interview`, `For ${r.jobTitle}. Thank you for recommending them!`);
      if (a.status === 'hired') await this.tellPerson(r, `${name} is hired`, amount ? `Your ${rupees(amount)} are on the way. Thank you!` : 'Thank you for recommending them!');
    }
    // Candidates deleted on the website: their name goes here too.
    const there = new Set(apps.map((a) => a.id)), gone = have.filter((r) => r.firstName && !there.has(r.id) && +r.createdAt < Date.now() - 3_600_000);
    for (const r of gone) await this.prisma.referral.update({ where: { id: r.id }, data: { firstName: null, ...(FINAL.includes(r.stage) ? {} : { stage: 'withdrawn' }) } });
  }
  /** Twice an hour, and only when somebody has a personal link. */
  @Cron('*/10 * * * *')
  async refresh() {
    if (Date.now() - this.lastSync < 25 * 60_000) return;
    const org = await this.prisma.organization.findFirst({ where: { name: { startsWith: 'wefik', mode: 'insensitive' }, employees: { some: { refCode: { not: null } } } }, select: { id: true } });
    if (!org) return;
    await this.sync(org.id).catch((e) => { this.lastSync = Date.now(); this.logger.warn(`Referrals: ${e?.message}`); });
  }
}
