import { BadRequestException } from '@nestjs/common';

export const MAX_FILE = 9 * 1024 * 1024;
const starts = (b: Buffer, ...hex: string[]) => hex.some((h) => b.subarray(0, h.length / 2).toString('hex') === h);
const ZIP = '504b0304', OLE = 'd0cf11e0';
const KINDS: Record<string, { mime: string; is: (b: Buffer) => boolean }> = {
  pdf: { mime: 'application/pdf', is: (b) => b.subarray(0, 1024).includes('%PDF-') },
  jpg: { mime: 'image/jpeg', is: (b) => starts(b, 'ffd8ff') },
  png: { mime: 'image/png', is: (b) => starts(b, '89504e47') },
  webp: { mime: 'image/webp', is: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
  gif: { mime: 'image/gif', is: (b) => starts(b, '47494638') },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', is: (b) => starts(b, ZIP) },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', is: (b) => starts(b, ZIP) },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', is: (b) => starts(b, ZIP) },
  doc: { mime: 'application/msword', is: (b) => starts(b, OLE) },
  xls: { mime: 'application/vnd.ms-excel', is: (b) => starts(b, OLE) },
  zip: { mime: 'application/zip', is: (b) => starts(b, ZIP) },
  txt: { mime: 'text/plain; charset=utf-8', is: (b) => !b.includes(0) },
  csv: { mime: 'text/csv; charset=utf-8', is: (b) => !b.includes(0) },
};

/** The type comes from the ending and has to match the content; what the browser says does not count. */
export function checkFile(f: { originalname: string; buffer: Buffer }): { name: string; mime: string } {
  // Multer reads names as latin1; browsers send UTF-8.
  const utf = Buffer.from(f.originalname, 'latin1').toString('utf8');
  const name = (utf.includes('\ufffd') ? f.originalname : utf).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/g, '').trim().slice(-120) || 'file';
  const ext = name.split('.').pop()!.toLowerCase().replace(/^jpeg$/, 'jpg');
  const kind = Object.prototype.hasOwnProperty.call(KINDS, ext) ? KINDS[ext] : null;
  if (!f.buffer.length) throw new BadRequestException(`${name} is empty`);
  if (!kind || !kind.is(f.buffer)) throw new BadRequestException(`${name} cannot be used. Send a PDF, picture, Word, Excel, PowerPoint, text or ZIP file`);
  return { name, mime: kind.mime };
}
/** May the browser show it, or only save it? */
export const isShown = (mime: string) => mime === 'application/pdf' || mime.startsWith('image/');
