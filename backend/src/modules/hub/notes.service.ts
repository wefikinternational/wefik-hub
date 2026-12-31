import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { KeysService } from './keys.service';
import { decrypt, encrypt } from './vault-crypto';

const COLORS = ['people', 'time', 'leave', 'learning', 'pay', 'reports'], MAX = 1000;
type Body = { title: string; text: string; list: { text: string; done: boolean }[] | null };

/** Everybody's own notepad. Nobody else can read it, and it is encrypted in the database. */
@Injectable()
export class NotesService {
  constructor(private prisma: PrismaService, private keys: KeysService) {}

  private body(d: any): Body {
    const list = Array.isArray(d?.list) ? d.list.slice(0, 500).map((x: any) => ({ text: String(x?.text ?? '').slice(0, 1000), done: x?.done === true })) : null;
    const b = { title: String(d?.title ?? '').slice(0, 200), text: list ? '' : String(d?.text ?? ''), list };
    if (b.text.length > 50_000) throw new BadRequestException('This note is too long. Start a second one');
    return b;
  }
  private view(master: Buffer, r: any) { return { id: r.id, ...(JSON.parse(decrypt(master, r.id, r.box)) as Body), color: r.color, pinned: r.pinned, version: r.version, updatedAt: r.updatedAt }; }

  async list(user: any) {
    const master = await this.keys.master();
    return (await this.prisma.note.findMany({ where: { userId: user.id }, orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }] })).map((r) => this.view(master, r));
  }
  async create(user: any, d: any) {
    if ((await this.prisma.note.count({ where: { userId: user.id } })) >= MAX) throw new BadRequestException('You have very many notes. Delete some first');
    const master = await this.keys.master(), id = crypto.randomUUID();
    return this.view(master, await this.prisma.note.create({ data: { id, userId: user.id, box: encrypt(master, id, JSON.stringify(this.body(d))), color: COLORS.includes(d?.color) ? d.color : null, pinned: d?.pinned === true } }));
  }
  /** `version` is the one the person was looking at. Changed elsewhere meanwhile: both are kept, nothing is overwritten. */
  async change(user: any, id: string, d: any) {
    const body = this.body(d), master = await this.keys.master();
    const done = await this.prisma.note.updateMany({ where: { id, userId: user.id, version: Number(d?.version) || 0 }, data: { box: encrypt(master, id, JSON.stringify(body)), color: COLORS.includes(d?.color) ? d.color : null, pinned: d?.pinned === true, version: { increment: 1 } } });
    if (done.count) return this.view(master, await this.prisma.note.findUniqueOrThrow({ where: { id } }));
    if (!(await this.prisma.note.count({ where: { id, userId: user.id } }))) throw new NotFoundException('This note was deleted');
    return { ...(await this.create(user, { ...d, pinned: false })), copy: true };
  }
  async remove(user: any, id: string) {
    await this.prisma.note.deleteMany({ where: { id, userId: user.id } });
    return { ok: true };
  }
}
