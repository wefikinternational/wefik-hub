import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

export interface StoredFile {
  key: string;          // unique storage path
  driver: string;       // local | s3 | minio | cloudinary
  url?: string;         // public URL, only for files that are meant to be public
}

/** Keys of images stored on Cloudinary start with this prefix. */
const CLD_PREFIX = 'cloudinary:';
/** Raster images only: SVG can carry scripts, so it never goes to the public CDN. */
const CLD_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * File storage.
 *  - STORAGE_DRIVER=local      files on disk (dev; Render's disk is wiped on every deploy)
 *  - STORAGE_DRIVER=s3|minio   any S3-compatible store, incl. Supabase Storage (private bucket)
 *  - CLOUDINARY_URL set        uploads flagged `publicImage` (profile photos) go to Cloudinary;
 *                              everything else still uses STORAGE_DRIVER.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: string;
  private readonly localBase: string;
  private readonly cld: { cloud: string; key: string; secret: string } | null;
  private s3Client: any;

  constructor() {
    this.driver = process.env.STORAGE_DRIVER ?? 'local';
    this.localBase = process.env.STORAGE_LOCAL_PATH ?? '/opt/wefikhr/uploads';
    if (this.driver === 'local') {
      fs.mkdirSync(this.localBase, { recursive: true });
    }
    this.cld = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  }

  /** Upload a file buffer, returns the storage key */
  async upload(opts: {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    folder: string;   // e.g. "orgs/orgId/employees/empId/id_proof"
    /** Not sensitive and shown to others (avatars, logos): may go to the Cloudinary CDN. */
    publicImage?: boolean;
  }): Promise<StoredFile> {
    const ext  = path.extname(opts.originalName).toLowerCase().replace(/[^.a-z0-9]/g, '');
    const hash = crypto.randomBytes(12).toString('hex');

    if (opts.publicImage && this.cld && CLD_MIME.includes(opts.mimeType)) {
      return this.uploadCloudinary(opts.buffer, `${opts.folder}/${hash}`, opts.mimeType);
    }

    const key  = `${opts.folder}/${hash}${ext}`;
    if (this.driver === 'local') {
      return this.uploadLocal(opts.buffer, key);
    } else if (this.driver === 's3' || this.driver === 'minio') {
      return this.uploadS3(opts.buffer, key, opts.mimeType);
    }
    throw new Error(`Unknown storage driver: ${this.driver}`);
  }

  /** Get a readable stream or buffer for download */
  async getBuffer(key: string): Promise<Buffer> {
    if (key.startsWith(CLD_PREFIX)) {
      const res = await fetch(this.publicUrl(key)!);
      if (!res.ok) throw new Error(`Cloudinary fetch failed: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    }
    if (this.driver === 'local') {
      return fs.promises.readFile(this.localPath(key));
    } else if (this.driver === 's3' || this.driver === 'minio') {
      return this.downloadS3(key);
    }
    throw new Error(`Unknown storage driver: ${this.driver}`);
  }

  /** Delete a file */
  async delete(key: string): Promise<void> {
    if (key.startsWith(CLD_PREFIX)) {
      await this.deleteCloudinary(key);
      return;
    }
    if (this.driver === 'local') {
      await fs.promises.unlink(this.localPath(key)).catch(() => {});
      return;
    } else if (this.driver === 's3' || this.driver === 'minio') {
      await this.deleteS3(key);
    }
  }

  /** Direct public URL for a key, or null when the file is private (served through the API). */
  publicUrl(key: string): string | null {
    if (!key.startsWith(CLD_PREFIX)) return null;
    const cloud = this.cld?.cloud ?? process.env.CLOUDINARY_CLOUD_NAME;
    if (!cloud) return null;
    const publicId = key.slice(CLD_PREFIX.length);
    return `https://res.cloudinary.com/${cloud}/image/upload/${publicId.split('/').map(encodeURIComponent).join('/')}`;
  }

  getDriver(): string { return this.driver; }

  // ── Local Storage ─────────────────────────────────────────────────────────
  /** Resolve a key inside the upload root; refuses keys that escape it (../). */
  private localPath(key: string): string {
    const base = path.resolve(this.localBase);
    const full = path.resolve(base, key);
    if (full !== base && !full.startsWith(base + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  private async uploadLocal(buffer: Buffer, key: string): Promise<StoredFile> {
    const filePath = this.localPath(key);
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, buffer);
    this.logger.log(`Saved file locally: ${key}`);
    return { key, driver: 'local' };
  }

  // ── S3 / MinIO / Supabase Storage ─────────────────────────────────────────
  // Supabase: S3_ENDPOINT=https://<project-ref>.supabase.co/storage/v1/s3,
  // S3_REGION = the project's region, S3_BUCKET = a *private* bucket,
  // S3_ACCESS_KEY / S3_SECRET_KEY = Storage > S3 access keys.
  private async getS3Client() {
    if (this.s3Client) return this.s3Client;
    const { S3Client } = await import('@aws-sdk/client-s3');
    this.s3Client = new S3Client({
      region:   process.env.S3_REGION ?? 'us-east-1',
      endpoint: process.env.S3_ENDPOINT,
      credentials: {
        accessKeyId:     process.env.S3_ACCESS_KEY ?? '',
        secretAccessKey: process.env.S3_SECRET_KEY ?? '',
      },
      forcePathStyle: !!process.env.S3_ENDPOINT, // MinIO and Supabase need path-style
    });
    return this.s3Client;
  }

  private bucket() { return process.env.S3_BUCKET ?? 'wefikhr'; }

  private async uploadS3(buffer: Buffer, key: string, contentType: string): Promise<StoredFile> {
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this.getS3Client();
    await client.send(new PutObjectCommand({
      Bucket: this.bucket(), Key: key,
      Body: buffer, ContentType: contentType,
    }));
    this.logger.log(`Uploaded to ${this.driver}: ${key}`);
    // Buckets are private by default, so no URL: callers fall back to their API
    // download route. Set S3_PUBLIC_URL only for a deliberately public bucket.
    const pub = process.env.S3_PUBLIC_URL;
    return { key, driver: this.driver, url: pub ? `${pub.replace(/\/$/, '')}/${key}` : undefined };
  }

  private async downloadS3(key: string): Promise<Buffer> {
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this.getS3Client();
    const res = await client.send(new GetObjectCommand({ Bucket: this.bucket(), Key: key }));
    const chunks: Buffer[] = [];
    for await (const chunk of res.Body as any) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks);
  }

  private async deleteS3(key: string): Promise<void> {
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    const client = await this.getS3Client();
    await client.send(new DeleteObjectCommand({ Bucket: this.bucket(), Key: key }));
  }

  // ── Cloudinary (public images) ────────────────────────────────────────────
  private sign(params: Record<string, string>): string {
    const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
    return crypto.createHash('sha1').update(toSign + this.cld!.secret).digest('hex');
  }

  private async uploadCloudinary(buffer: Buffer, publicId: string, mimeType: string): Promise<StoredFile> {
    const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }));
    form.append('public_id', params.public_id);
    form.append('timestamp', params.timestamp);
    form.append('api_key', this.cld!.key);
    form.append('signature', this.sign(params));
    const res = await fetch(`https://api.cloudinary.com/v1_1/${this.cld!.cloud}/image/upload`, { method: 'POST', body: form });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Cloudinary upload failed: ${body?.error?.message ?? res.status}`);
    const key = `${CLD_PREFIX}${body.public_id}.${body.format}`;
    this.logger.log(`Uploaded to cloudinary: ${body.public_id}`);
    return { key, driver: 'cloudinary', url: body.secure_url };
  }

  private async deleteCloudinary(key: string): Promise<void> {
    if (!this.cld) return;
    const publicId = key.slice(CLD_PREFIX.length).replace(/\.[a-z0-9]+$/i, '');
    const params = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
    const form = new FormData();
    form.append('public_id', params.public_id);
    form.append('timestamp', params.timestamp);
    form.append('api_key', this.cld.key);
    form.append('signature', this.sign(params));
    await fetch(`https://api.cloudinary.com/v1_1/${this.cld.cloud}/image/destroy`, { method: 'POST', body: form }).catch(() => {});
  }
}

/** cloudinary://<api_key>:<api_secret>@<cloud_name> (the "API environment variable" in the Cloudinary console). */
function parseCloudinaryUrl(raw?: string) {
  if (!raw) return null;
  const m = raw.trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@([a-z0-9_-]+)$/i);
  if (!m) {
    new Logger(StorageService.name).warn('CLOUDINARY_URL is set but not in the form cloudinary://key:secret@cloud — ignored');
    return null;
  }
  return { key: m[1], secret: m[2], cloud: m[3] };
}
