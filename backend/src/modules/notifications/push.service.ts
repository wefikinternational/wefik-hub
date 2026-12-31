import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { newKeyPair, PushKeys, sendPush } from './web-push';

const KEY_NAME = 'web-push';
const MAX_DEVICES = 8;

/** Alerts go only to the push services of the browsers; any other address would let a user aim our server. */
export function isPushService(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || u.port || u.username) return false;
  return ['fcm.googleapis.com', 'web.push.apple.com', 'updates.push.services.mozilla.com'].includes(u.hostname) || /^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname);
}

const keyOf = (secret: string) => crypto.createHash('sha256').update(`server-keys:${secret}`).digest();
export function seal(value: string, secret: string): string {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const body = Buffer.concat([c.update(value, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function unseal(box: string, secret: string): string | null {
  try {
    const b = Buffer.from(box, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', keyOf(secret), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}

/** Alerts on phones and computers. The server makes its own key pair once and keeps it encrypted. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private keys: Promise<PushKeys> | null = null;
  constructor(private prisma: PrismaService) {}

  async publicKey() { return { key: (await this.keyPair()).publicKey }; }

  async subscribe(userId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
    if (!isPushService(sub.endpoint)) throw new BadRequestException('This browser cannot get alerts');
    // A device belongs to whoever signed in on it last.
    await this.prisma.pushSubscription.upsert({ where: { endpoint: sub.endpoint }, create: { userId, ...sub }, update: { userId, p256dh: sub.p256dh, auth: sub.auth } });
    const extra = await this.prisma.pushSubscription.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip: MAX_DEVICES, select: { id: true } });
    if (extra.length) await this.prisma.pushSubscription.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
    return { ok: true };
  }
  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
    return { ok: true };
  }

  /** Never throws: an alert that does not arrive must not stop the work that caused it. */
  async send(userId: string, note: { id: string; title: string; message: string; link?: string | null }) {
    try {
      const devices = await this.prisma.pushSubscription.findMany({ where: { userId } });
      if (!devices.length) return;
      const keys = await this.keyPair();
      const text = JSON.stringify({ title: note.title, body: note.message.slice(0, 500), link: note.link ?? '/notifications', tag: note.id });
      await Promise.all(devices.map(async (d) => {
        const status = await sendPush(d, text, keys).catch((e) => e?.message);
        if (status === 404 || status === 410) await this.prisma.pushSubscription.deleteMany({ where: { id: d.id } });
        else if (!(status >= 200 && status < 300)) this.logger.warn(`Alert not sent: ${status}`);
      }));
    } catch (e: any) { this.logger.warn(`Alerts: ${e?.message}`); }
  }

  private keyPair() {
    this.keys ??= this.loadKeys().catch((e) => { this.keys = null; throw e; });
    return this.keys;
  }
  private async loadKeys(): Promise<PushKeys> {
    const secret = process.env.JWT_SECRET ?? '';
    const read = async () => { const row = await this.prisma.serverKey.findUnique({ where: { name: KEY_NAME } }); const v = row && unseal(row.value, secret); return v ? JSON.parse(v) : null; };
    const have = await read();
    if (have) return have;
    // First use, or JWT_SECRET was changed: old devices have to switch alerts on again.
    const value = seal(JSON.stringify(newKeyPair()), secret);
    await this.prisma.$transaction([this.prisma.serverKey.deleteMany({ where: { name: KEY_NAME } }), this.prisma.pushSubscription.deleteMany({}), this.prisma.serverKey.create({ data: { name: KEY_NAME, value } })]);
    return (await read())!;
  }
}
