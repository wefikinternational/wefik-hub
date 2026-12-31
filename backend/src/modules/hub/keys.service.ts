import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { openMaster, sealMaster } from './vault-crypto';

const NAME = 'vault-master';
/** Any one of these opens the key, so changing one of them loses nothing. JWT_SECRET_OLD: the secret before a change. */
const now = () => ({ jwt: process.env.JWT_SECRET ?? '', setup: process.env.SETUP_KEY ?? '' });

/** The one key that everything private in the hub is encrypted with. It is made once and never replaced. */
@Injectable()
export class KeysService {
  private key: Promise<Buffer> | null = null;
  constructor(private prisma: PrismaService) {}

  master(): Promise<Buffer> {
    this.key ??= this.load().catch((e) => { this.key = null; throw e; });
    return this.key;
  }

  private async load(): Promise<Buffer> {
    if (!process.env.JWT_SECRET) throw new ServiceUnavailableException('The vault is closed: the server has no secret');
    await this.prisma.serverKey.createMany({ data: [{ name: NAME, value: sealMaster(crypto.randomBytes(32), now()) }], skipDuplicates: true });
    const { value } = await this.prisma.serverKey.findUniqueOrThrow({ where: { name: NAME } });
    const open = openMaster(value, now()) ?? openMaster(value, { jwt: process.env.JWT_SECRET_OLD ?? '' });
    // Never make a new key here: what is encrypted with the old one would be lost.
    if (!open) throw new ServiceUnavailableException('The vault is closed because the secret of the server was changed. Put the former JWT_SECRET into JWT_SECRET_OLD');
    if (open.stale || !openMaster(value, now())) await this.prisma.serverKey.update({ where: { name: NAME }, data: { value: sealMaster(open.key, now()) } });
    return open.key;
  }
}
