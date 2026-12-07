import { BadRequestException, GoneException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';
import { fetchPublicImage } from './logo-fetch';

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

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    @Optional() private email?: EmailService,
  ) {}

  /**
   * Issue the certificate for a completed enrollment if the course gives one. Idempotent: an
   * existing certificate (also a revoked one) is never replaced. The employee is told about a new
   * one unless `notify` is false (backfill of old completions).
   */
  async issueIfDue(db: Db, enrollmentId: string, notify = true) {
    const e = await db.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true, orgId: true, employeeId: true, courseId: true, status: true, completedAt: true,
        certificate: { select: { id: true } },
        course: { select: { title: true, certificateEnabled: true } },
        employee: { select: { firstName: true, lastName: true, userId: true } },
        org: { select: { name: true } },
      },
    });
    if (!e || e.status !== 'COMPLETED' || e.certificate || !e.course.certificateEnabled) return null;
    const cert = await db.certificate.upsert({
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
    if (notify && e.employee.userId) {
      // Inside a transaction the row is not visible yet: tell the employee once it is committed.
      const recipientId = e.employee.userId;
      const send = () => this.notifyIssued(cert.id, recipientId);
      if (db === this.prisma) void send();
      else setTimeout(send, 3000).unref?.();
    }
    return cert;
  }

  private async notifyIssued(certificateId: string, recipientId: string) {
    try {
      const c = await this.prisma.certificate.findUnique({
        where: { id: certificateId },
        select: {
          orgId: true, courseTitle: true, revokedAt: true, code: true,
          org: { select: { name: true, logoUrl: true } },
          employee: { select: { firstName: true, user: { select: { email: true } } } },
        },
      });
      if (!c || c.revokedAt) return;
      await this.notifications.createNotification({
        orgId: c.orgId,
        recipientId,
        title: 'Certificate earned',
        message: `You completed "${c.courseTitle}". Your certificate is ready to download in My Learning.`,
        type: 'LEARNING',
        link: '/learning/open',
      });
      const to = c.employee?.user?.email;
      if (to && this.email?.enabled) {
        await this.email.sendLearningEmail({
          to,
          name: c.employee.firstName,
          subject: 'Certificate earned',
          message: `Well done! You completed "${c.courseTitle}".
Your certificate (ID ${c.code}) is ready to download on WEFIK Learning.`,
          actionUrl: lmsUrl(),
          actionText: 'Open WEFIK Learning',
          companyName: c.org?.name,
          logoUrl: c.org?.logoUrl ?? undefined,
        });
      }
    } catch (err) {
      this.logger.warn(`Certificate notification failed for ${certificateId}: ${(err as Error).message}`);
    }
  }

  /** HR withdraws a certificate (e.g. issued by mistake). The verify page then reports it as not valid. */
  async revoke(user: { id?: string; orgId: string }, id: string, reason?: string) {
    const c = await this.mustGet(user.orgId, id);
    if (c.revokedAt) throw new BadRequestException('This certificate is already revoked');
    const why = reason?.trim();
    if (!why) throw new BadRequestException('Give a reason for revoking');
    return this.prisma.certificate.update({
      where: { id },
      data: { revokedAt: new Date(), revokedById: user.id ?? null, revokeReason: why.slice(0, 500) },
      select: { id: true, code: true, employeeName: true, courseTitle: true, revokedAt: true, revokeReason: true },
    });
  }

  async restore(orgId: string, id: string) {
    const c = await this.mustGet(orgId, id);
    if (!c.revokedAt) throw new BadRequestException('This certificate is not revoked');
    return this.prisma.certificate.update({
      where: { id },
      data: { revokedAt: null, revokedById: null, revokeReason: null },
      select: { id: true, code: true, employeeName: true, courseTitle: true, revokedAt: true },
    });
  }

  /** For downloads: a revoked certificate is no longer handed out. */
  assertNotRevoked(c: { revokedAt: Date | null }) {
    if (c.revokedAt) throw new GoneException('This certificate has been revoked');
  }

  /** Issue any certificates still missing for these completed enrollments (backfill). Never throws. */
  async backfill(where: Prisma.EnrollmentWhereInput) {
    const missing = await this.prisma.enrollment.findMany({
      where: { ...where, status: 'COMPLETED', certificate: null, course: { certificateEnabled: true } },
      select: { id: true },
      take: 500,
    });
    for (const { id } of missing) {
      await this.issueIfDue(this.prisma, id, false).catch((err) =>
        this.logger.warn(`Certificate backfill failed for enrollment ${id}: ${(err as Error).message}`),
      );
    }
  }

  async listForEmployee(orgId: string, employeeId: string) {
    await this.backfill({ orgId, employeeId });
    return this.prisma.certificate.findMany({
      where: { orgId, employeeId },
      orderBy: { issuedAt: 'desc' },
      select: { id: true, code: true, courseId: true, courseTitle: true, completedAt: true, issuedAt: true, revokedAt: true },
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
        revokedAt: true, revokeReason: true,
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
      select: { code: true, employeeName: true, courseTitle: true, orgName: true, completedAt: true, issuedAt: true, revokedAt: true },
    });
    if (!c) return { valid: false };
    // A revoked certificate is reported as such, without the holder's details.
    if (c.revokedAt) return { valid: false, revoked: true, code: c.code, revokedAt: c.revokedAt };
    const { revokedAt, ...shown } = c;
    void revokedAt;
    return { valid: true, ...shown };
  }

  fileName(c: { courseTitle: string; code: string }) {
    const slug = c.courseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'course';
    return `certificate-${slug}-${c.code}.pdf`;
  }

  /** The company logo (Company Profile > Logo URL) for the PDF, or null when there is none or it cannot be fetched. */
  private async orgLogo(orgId: string): Promise<Buffer | null> {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { logoUrl: true } });
    if (!org?.logoUrl) return null;
    return fetchPublicImage(org.logoUrl).catch((err) => {
      this.logger.warn(`Certificate logo skipped for org ${orgId}: ${(err as Error).message}`);
      return null;
    });
  }

  /** A4 landscape PDF. Uses the built-in Helvetica/Times fonts (Latin characters). */
  async renderPdf(c: { orgId?: string; code: string; employeeName: string; courseTitle: string; orgName: string; completedAt: Date }): Promise<Buffer> {
    const logo = c.orgId ? await this.orgLogo(c.orgId) : null;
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

      let top = 78;
      if (logo) {
        try {
          doc.image(logo, W / 2 - 80, 52, { fit: [160, 48], align: 'center', valign: 'center' });
          top = 106;
        } catch {
          // Not a PNG/JPEG pdfkit can read: leave it out.
        }
      }
      center(c.orgName.toUpperCase(), top, 'Helvetica-Bold', 13, brand);
      const shift = top - 78;
      center('Certificate of Completion', 120 + shift, 'Times-Bold', 40, ink);
      center('This is to certify that', 200 + shift * 0.6, 'Helvetica', 14, muted);
      // Long names/titles wrap: each line below starts where the previous text ended.
      center(c.employeeName, 228 + shift * 0.6, 'Times-BoldItalic', 34, ink);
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
