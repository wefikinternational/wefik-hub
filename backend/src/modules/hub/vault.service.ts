import { BadRequestException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { audienceText, inAudience } from './audience';
import { BoxService, HubFile, shown, Upload } from './box.service';
import { KeysService } from './keys.service';
import { httpLink, isHr, PeopleService, text } from './people.service';
import { decrypt, encrypt, makeUnlock, readUnlock, UNLOCK_MS } from './vault-crypto';

const KINDS = ['PASSWORD', 'LINK', 'DOCUMENT', 'NOTE'];
const MB = 1024 * 1024, OWN_MB = 100, MAX_ITEMS = 1000;
const TRIES = 5, WAIT = 15 * 60_000;

/**
 * The vault. Own items exist only for their owner: for everybody else, HR included, they answer "not found".
 * What is inside is encrypted and never written to a log.
 */
@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);
  private readonly tries = new Map<string, { n: number; until: number }>();
  constructor(private prisma: PrismaService, private people: PeopleService, private box: BoxService, private keys: KeysService) {}

  // ── The login password opens the vault for ten minutes ──
  async unlock(user: any, password: unknown) {
    const now = Date.now(), t = this.tries.get(user.id);
    if (t && t.until <= now) this.tries.delete(user.id);
    else if (t && t.n >= TRIES) throw new HttpException('Too many wrong passwords. Try again in 15 minutes', 429);
    // Counted before the check, so that many tries at the same moment do not slip through.
    const mine = { n: (this.tries.get(user.id)?.n ?? 0) + 1, until: now + WAIT };
    this.tries.set(user.id, mine);
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (typeof password !== 'string' || !(await bcrypt.compare(password.slice(0, 200), u.passwordHash))) throw new BadRequestException('That is not your login password');
    this.tries.delete(user.id);
    return { key: makeUnlock(await this.keys.master(), user.id, u.passwordHash), seconds: UNLOCK_MS / 1000 };
  }
  private async mustBeOpen(user: any, key?: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
    if (!readUnlock(await this.keys.master(), key, user.id, u.passwordHash)) throw new ForbiddenException('Open the vault with your login password first');
  }

  // ── Reading ──
  async list(user: any) {
    const hr = isHr(user), me = await this.people.me(user);
    const rows = await this.prisma.vaultItem.findMany({ where: { orgId: user.orgId, OR: [{ ownerId: user.id }, { ownerId: null }] }, orderBy: [{ title: 'asc' }], ...(hr ? { include: { _count: { select: { opens: true } } } } : {}) });
    const own = rows.filter((r) => r.ownerId === user.id), company = rows.filter((r) => !r.ownerId && (hr || (me && inAudience(r.audience as any, me))));
    const names = hr ? await this.people.names(user.orgId, company.map((r) => r.audience as any)) : null;
    return {
      mine: own.map((r) => this.view(r)),
      company: company.map((r: any) => ({ ...this.view(r), ...(names ? { audience: r.audience, audienceText: audienceText(r.audience, names), opened: r._count.opens } : {}) })),
      used: own.reduce((n, r) => n + r.size, 0), limit: OWN_MB * MB, files: this.box.ready(),
    };
  }
  private view(r: any) { return { id: r.id, kind: r.kind, title: r.title, file: shown(r.file ? [r.file] : [])[0] ?? null, updatedAt: r.updatedAt }; }

  private async one(user: any, id: string, change = false) {
    const r = await this.prisma.vaultItem.findFirst({ where: { id, orgId: user.orgId } });
    if (r?.ownerId === user.id) return r!;
    const may = r && !r.ownerId && (isHr(user) || inAudience(r.audience as any, await this.working(user)));
    if (!may) throw new NotFoundException('This is no longer in the vault');
    if (change && !isHr(user)) throw new ForbiddenException('Only HR can change what HR added');
    return r!;
  }
  /** Company things are for people who work here: without an active employee record there are none. */
  private async working(user: any) {
    const me = await this.people.me(user);
    if (!me) throw new NotFoundException('This is no longer in the vault');
    return me;
  }

  async open(user: any, id: string, key?: string) {
    const r = await this.one(user, id);
    if (r.kind !== 'LINK') await this.mustBeOpen(user, key);
    await this.log(user, r);
    return { ...this.view(r), ...(r.box ? JSON.parse(decrypt(await this.keys.master(), r.id, r.box)) : {}) };
  }
  async file(user: any, id: string, key?: string) {
    const r = await this.one(user, id);
    await this.mustBeOpen(user, key);
    await this.log(user, r);
    return r.file as unknown as HubFile | undefined;
  }
  private async log(user: any, r: any) {
    if (r.ownerId || isHr(user)) return;
    const p = await this.prisma.employee.findFirst({ where: { id: user.employeeId ?? '' }, select: { firstName: true, lastName: true } });
    const name = p ? `${p.firstName} ${p.lastName ?? ''}`.trim() : 'Somebody';
    // Opening a document reads its details and then its file: that is one time.
    const just = await this.prisma.vaultOpen.findFirst({ where: { itemId: r.id, name, at: { gt: new Date(Date.now() - 60_000) } }, select: { id: true } });
    if (!just) await this.prisma.vaultOpen.create({ data: { itemId: r.id, name } });
  }
  async opens(user: any, id: string) {
    const r = await this.one(user, id);
    if (r.ownerId) return [];
    return this.prisma.vaultOpen.findMany({ where: { itemId: id }, orderBy: { at: 'desc' }, take: 100, select: { id: true, name: true, at: true } });
  }

  // ── Writing ──
  private fields(kind: string, d: any) {
    const title = text(d?.title, 120);
    if (!title) throw new BadRequestException('Give it a name');
    const url = httpLink(d.url), f = { username: text(d.username, 300), password: d.password ? String(d.password) : null, url, text: text(d.text, 20_000) };
    if (f.password && f.password.length > 1000) throw new BadRequestException('The password is too long');
    if (kind === 'PASSWORD' && !f.password) throw new BadRequestException('Type the password');
    if (kind === 'LINK' && !url) throw new BadRequestException('Type the link');
    if (kind === 'NOTE' && !f.text) throw new BadRequestException('Write something');
    return { title, secret: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
  }
  async create(user: any, d: any, files: Upload[]) {
    const company = d.company === true;
    if (company && !isHr(user)) throw new ForbiddenException('Only HR can add something for others');
    if (!KINDS.includes(d.kind)) throw new BadRequestException('Choose what to save');
    if (d.kind === 'DOCUMENT' && !files.length) throw new BadRequestException('Choose the file');
    const { title, secret } = this.fields(d.kind, d), audience = company ? await this.people.audience(user.orgId, d.audience) : null;
    if (!company) await this.room(user, files[0]?.buffer.length ?? 0);
    const id = crypto.randomUUID(), master = await this.keys.master(), [file] = await this.box.save(user.orgId, files.slice(0, 1));
    const r = await this.prisma.vaultItem.create({ data: { id, orgId: user.orgId, ownerId: company ? null : user.id, kind: d.kind, title, box: encrypt(master, id, JSON.stringify(secret)), file: file ?? undefined, size: file?.size ?? 0, audience: audience ?? undefined, createdBy: user.id } })
      .catch(async (e) => { await this.box.drop(file ? [file] : []); throw e; });
    if (company) void this.tell(user, audience).catch(() => null);
    return this.view(r);
  }
  private async tell(user: any, audience: any) {
    // Not what it is: alerts show up on locked screens.
    await this.people.tell(user.orgId, (await this.people.of(user.orgId, audience)).map((p) => p.user?.id), { title: 'New in your vault', message: 'HR added something for you. Open your vault to see it.', type: 'VAULT', link: '/vault' }, user.id);
  }
  async change(user: any, id: string, d: any, files: Upload[], key?: string) {
    const r = await this.one(user, id, true);
    if (r.kind !== 'LINK') await this.mustBeOpen(user, key);
    const { title, secret } = this.fields(r.kind, d), audience = r.ownerId ? undefined : d.audience ? await this.people.audience(user.orgId, d.audience) : undefined;
    if (r.ownerId && files.length) await this.room(user, files[0].buffer.length - r.size, false);
    const [file] = await this.box.save(user.orgId, files.slice(0, 1));
    const saved = await this.prisma.vaultItem.update({ where: { id }, data: { title, box: encrypt(await this.keys.master(), id, JSON.stringify(secret)), ...(audience ? { audience } : {}), ...(file ? { file, size: file.size } : {}) } })
      .catch(async (e) => { await this.box.drop(file ? [file] : []); throw e; });
    if (file && r.file) await this.box.drop([r.file as any]);
    return this.view(saved);
  }
  async remove(user: any, id: string) {
    const r = await this.one(user, id, true);
    await this.prisma.vaultItem.delete({ where: { id } });
    if (r.file) await this.box.drop([r.file as any]);
    return { ok: true };
  }
  private async room(user: any, bytes: number, isNew = true) {
    const a = await this.prisma.vaultItem.aggregate({ where: { ownerId: user.id }, _sum: { size: true }, _count: true });
    if ((a._sum.size ?? 0) + bytes > OWN_MB * MB) throw new BadRequestException(`Your vault is full (${OWN_MB} MB). Delete a document first`);
    if (isNew && a._count >= MAX_ITEMS) throw new BadRequestException('Your vault has too many things in it');
  }

  /** The own things of accounts that no longer exist, with their files. */
  @Cron('*/10 * * * *')
  async housekeeping() {
    const left = await this.prisma.$queryRaw<{ id: string; file: any }[]>`SELECT v."id", v."file" FROM "vault_items" v WHERE v."owner_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = v."owner_id") LIMIT 200`;
    if (!left.length) return;
    await this.box.drop(left.map((r) => r.file).filter(Boolean));
    await this.prisma.vaultItem.deleteMany({ where: { id: { in: left.map((r) => r.id) } } });
    this.logger.log(`Vault: ${left.length} things of deleted accounts removed`);
  }
}
