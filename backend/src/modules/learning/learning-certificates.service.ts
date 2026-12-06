import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../prisma/prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

/** No 0/O, 1/I/L: the code is read off paper and typed into the verify page. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** WFK-XXXX-XXXX: 8 random characters (~39 bits), unguessable for the public verify page. */
export function newCertificateCode(bytes: Buffer = randomBytes(8)): string {
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return `WFK-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

/** Accepts "wfk 7k3m q9td", "WFK-7K3M-Q9TD" etc. Returns null when it cannot be a code. */
export function normalizeCertificateCode(input: string): string | null {
  const s = String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = s.startsWith('WFK') ? s.slice(3) : s;
  if (body.length !== 8 || [...body].some((c) => !ALPHABET.includes(c))) return null;
  return `WFK-${body.slice(0, 4)}-${body.slice(4)}`;
}

const lmsUrl = () => (process.env.LMS_URL || 'http://localhost:3002').replace(/\/$/, '');
const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: process.env.TZ || 'Asia/Kolkata' });

/**
 * Course completion certificates.
 * Issued when an enrollment becomes COMPLETED (LearningProgressService.recompute) for courses
 * with certificateEnabled; completions from before this feature are issued on first lookup.
 */
@Injectable()
export class LearningCertificatesService {
  private readonly logger = new Logger(LearningCertificatesService.name);

  constructor(private prisma: PrismaService) {}

  /** Issue the certificate for a completed enrollment if the course gives one. Idempotent. */
  async issueIfDue(db: Db, enrollmentId: string) {
    const e = await db.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true, orgId: true, employeeId: true, courseId: true, status: true, completedAt: true,
        certificate: { select: { id: true } },
        course: { select: { title: true, certificateEnabled: true } },
        employee: { select: { firstName: true, lastName: true } },
        org: { select: { name: true } },
      },
    });
    if (!e || e.status !== 'COMPLETED' || e.certificate || !e.course.certificateEnabled) return null;
    return db.certificate.upsert({
      where: { enrollmentId: e.id },
      update: {},
      create: {
        orgId: e.orgId,
        enrollmentId: e.id,
        employeeId: e.employeeId,
        courseId: e.courseId,
        code: newCertificateCode(),
        employeeName: `${e.employee.firstName} ${e.employee.lastName ?? ''}`.trim(),
        courseTitle: e.course.title,
        orgName: e.org.name,
        completedAt: e.completedAt ?? new Date(),
      },
    });
  }

  /** Issue any certificates still missing for these completed enrollments (backfill). Never throws. */
  async backfill(where: Prisma.EnrollmentWhereInput) {
    const missing = await this.prisma.enrollment.findMany({
      where: { ...where, status: 'COMPLETED', certificate: null, course: { certificateEnabled: true } },
      select: { id: true },
      take: 500,
    });
    for (const { id } of missing) {
      await this.issueIfDue(this.prisma, id).catch((err) =>
        this.logger.warn(`Certificate backfill failed for enrollment ${id}: ${(err as Error).message}`),
      );
    }
  }

  async listForEmployee(orgId: string, employeeId: string) {
    await this.backfill({ orgId, employeeId });
    return this.prisma.certificate.findMany({
      where: { orgId, employeeId },
      orderBy: { issuedAt: 'desc' },
      select: { id: true, code: true, courseId: true, courseTitle: true, completedAt: true, issuedAt: true },
    });
  }

  async listForOrg(orgId: string, filter: { courseId?: string; employeeId?: string; search?: string } = {}) {
    await this.backfill({ orgId, ...(filter.courseId ? { courseId: filter.courseId } : {}), ...(filter.employeeId ? { employeeId: filter.employeeId } : {}) });
    const where: Prisma.CertificateWhereInput = { orgId };
    if (filter.courseId) where.courseId = filter.courseId;
    if (filter.employeeId) where.employeeId = filter.employeeId;
    if (filter.search?.trim()) {
      const s = filter.search.trim();
      where.OR = [
        { employeeName: { contains: s, mode: 'insensitive' } },
        { courseTitle: { contains: s, mode: 'insensitive' } },
        { code: { contains: s.toUpperCase() } },
      ];
    }
    return this.prisma.certificate.findMany({
      where,
      orderBy: { issuedAt: 'desc' },
      take: 1000,
      select: {
        id: true, code: true, employeeName: true, courseTitle: true, completedAt: true, issuedAt: true,
        employee: { select: { id: true, employeeCode: true, department: { select: { name: true } } } },
      },
    });
  }

  /** Certificate within an org (and, for a learner, their own). */
  async mustGet(orgId: string, id: string, employeeId?: string) {
    const c = await this.prisma.certificate.findFirst({ where: { id, orgId, ...(employeeId ? { employeeId } : {}) } });
    if (!c) throw new NotFoundException('Certificate not found');
    return c;
  }

  /** Public verification. Only what is printed on the certificate itself. */
  async verify(rawCode: string) {
    const code = normalizeCertificateCode(rawCode);
    if (!code) return { valid: false };
    const c = await this.prisma.certificate.findUnique({
      where: { code },
      select: { code: true, employeeName: true, courseTitle: true, orgName: true, completedAt: true, issuedAt: true },
    });
    return c ? { valid: true, ...c } : { valid: false };
  }

  fileName(c: { courseTitle: string; code: string }) {
    const slug = c.courseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'course';
    return `certificate-${slug}-${c.code}.pdf`;
  }

  /** A4 landscape PDF. Uses the built-in Helvetica/Times fonts (Latin characters). */
  renderPdf(c: { code: string; employeeName: string; courseTitle: string; orgName: string; completedAt: Date }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4', layout: 'landscape', margin: 0,
        info: { Title: `Certificate - ${c.courseTitle}`, Author: c.orgName, Subject: `Certificate ${c.code}` },
      });
      const chunks: Buffer[] = [];
      doc.on('data', (b: Buffer) => chunks.push(b));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const W = doc.page.width, H = doc.page.height;
      const brand = '#4f46e5', ink = '#0f172a', muted = '#64748b';

      doc.rect(0, 0, W, H).fill('#ffffff');
      doc.lineWidth(6).strokeColor(brand).rect(24, 24, W - 48, H - 48).stroke();
      doc.lineWidth(1).strokeColor('#c7d2fe').rect(36, 36, W - 72, H - 72).stroke();

      const center = (text: string, y: number, font: string, size: number, color: string) =>
        doc.font(font).fontSize(size).fillColor(color).text(text, 80, y, { width: W - 160, align: 'center' });

      center(c.orgName.toUpperCase(), 78, 'Helvetica-Bold', 13, brand);
      center('Certificate of Completion', 120, 'Times-Bold', 40, ink);
      center('This is to certify that', 200, 'Helvetica', 14, muted);
      // Long names/titles wrap: each line below starts where the previous text ended.
      center(c.employeeName, 228, 'Times-BoldItalic', 34, ink);
      const rule = doc.y + 6;
      doc.moveTo(W / 2 - 180, rule).lineTo(W / 2 + 180, rule).lineWidth(0.8).strokeColor('#cbd5e1').stroke();
      center('has successfully completed the course', rule + 16, 'Helvetica', 14, muted);
      center(c.courseTitle, doc.y + 8, 'Helvetica-Bold', c.courseTitle.length > 90 ? 18 : 22, ink);
      center(`Completed on ${fmtDate(c.completedAt)}`, doc.y + 18, 'Helvetica', 13, muted);

      const footY = H - 118;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(ink).text(c.orgName, 80, footY, { width: 300 });
      doc.font('Helvetica').fontSize(9).fillColor(muted).text('Issued through WEFIK Learning', 80, footY + 16, { width: 300 });
      doc.font('Helvetica-Bold').fontSize(11).fillColor(ink).text(`Certificate ID: ${c.code}`, W - 380, footY, { width: 300, align: 'right' });
      doc.font('Helvetica').fontSize(9).fillColor(muted)
        .text(`Verify at ${lmsUrl()}/verify/${c.code}`, W - 380, footY + 16, { width: 300, align: 'right' });

      doc.end();
    });
  }
}
