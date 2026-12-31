import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import type { Response } from 'express';
import { StorageService } from '../storage/storage.service';
import { checkFile, isShown } from './files';
import { KeysService } from './keys.service';
import { decryptBytes, encryptBytes } from './vault-crypto';

export type HubFile = { id: string; name: string; mime: string; size: number; key: string };
export type Upload = { originalname: string; buffer: Buffer };

/** Files of notices and the vault: encrypted here, kept on Cloudinary, never on our own disk. */
@Injectable()
export class BoxService {
  private readonly logger = new Logger(BoxService.name);
  constructor(private storage: StorageService, private keys: KeysService) {}

  ready() { return this.storage.keepsPrivateImages(); }

  async save(orgId: string, files: Upload[]): Promise<HubFile[]> {
    if (!files.length) return [];
    if (!this.ready()) throw new BadRequestException('Files are not possible yet: Cloudinary is not connected to the server');
    const checked = files.map((f) => ({ ...checkFile(f), buffer: f.buffer }));
    const master = await this.keys.master(), out: HubFile[] = [];
    try {
      for (const f of checked) {
        const id = crypto.randomUUID();
        const { key } = await this.storage.uploadPrivateFile(encryptBytes(master, id, f.buffer), `orgs/${orgId}/hub`);
        out.push({ id, name: f.name, mime: f.mime, size: f.buffer.length, key });
      }
      return out;
    } catch (e: any) {
      this.logger.error(`File not saved: ${e?.message}`);
      await this.drop(out);
      throw new BadRequestException('The file could not be saved. Try again in a moment');
    }
  }

  async send(res: Response, file: HubFile | undefined) {
    if (!file) throw new NotFoundException('File not found');
    const buffer = decryptBytes(await this.keys.master(), file.id, await this.storage.getBuffer(file.key).catch((e) => { this.logger.error(`File not read: ${e?.message}`); throw new BadRequestException('The file cannot be opened right now. Try again'); }));
    res.set({ 'Content-Type': file.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'",
      'Content-Disposition': `${isShown(file.mime) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}` });
    res.send(buffer);
  }

  async drop(files: HubFile[] | null | undefined) {
    for (const f of files ?? []) await this.storage.delete(f.key).catch((e) => this.logger.warn(`File not deleted: ${e?.message}`));
  }
}
/** What the browser may know about a file. */
export const shown = (files: any) => ((files ?? []) as HubFile[]).map(({ id, name, mime, size }) => ({ id, name, mime, size }));
