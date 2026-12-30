import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    const host = process.env.SMTP_HOST;
    // Without a password nothing can be sent, so stay "off": HR then sees temporary
    // passwords on screen instead of being told they were emailed.
    if (!host || !process.env.SMTP_PASS) {
      this.logger.warn('SMTP not configured — emails will be logged to console only');
      return;
    }
    this.transporter = nodemailer.createTransport({
      host,
      port: parseInt(process.env.SMTP_PORT ?? '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }

  /** True when emails really go out (ENABLE_EMAILS=true and SMTP configured). Without it, callers show credentials to HR instead. */
  get enabled(): boolean {
    return process.env.ENABLE_EMAILS === 'true' && !!this.transporter;
  }

  private async send(opts: { to: string; subject: string; html: string }) {
    opts = { ...opts, subject: String(opts.subject).replace(/[\r\n]+/g, ' ') };
    // Global Email Toggle: Disabled by default. Set ENABLE_EMAILS=true in .env to enable.
    const isEmailEnabled = process.env.ENABLE_EMAILS === 'true';
    if (!isEmailEnabled) {
      this.logger.log(`[EMAILS DISABLED] Skipped email sending to ${opts.to} | Subject: ${opts.subject}`);
      return;
    }

    const from = process.env.SMTP_FROM ?? 'WEFIK <info@wefik.in>';
    if (!this.transporter) {
      this.logger.log(`[EMAIL] To: ${opts.to} | Subject: ${opts.subject}`);
      this.logger.debug(opts.html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim());
      return;
    }
    try {
      await this.transporter.sendMail({ from, ...opts });
      this.logger.log(`Email sent to ${opts.to}: ${opts.subject}`);
    } catch (e) {
      this.logger.error(`Failed to send email to ${opts.to}: ${(e as any).message}`);
    }
  }

  async sendOrgAdminInvite(opts: {
    to: string;
    orgName: string;
    adminName?: string;
    tempPassword: string;
    loginUrl: string;
    logoUrl?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `You're invited to manage ${opts.orgName} on WefikHR`,
      html: this.getBaseTemplate(
        `<p style="font-size: 16px; margin-top: 0;">Welcome to WefikHR${h.adminName ? `, ${h.adminName}` : ''}!</p>
        <p>You've been set up as the <strong>Organization Admin</strong> for <strong>${h.orgName}</strong>. Your account is ready — log in to start setting up your organization.</p>
        <p><strong>Your Login Credentials:</strong></p>
        <p style="background: #f8f9fa; padding: 15px; border-radius: 4px;">
          Email: <strong>${h.to}</strong><br>
          Password: <strong>${h.tempPassword}</strong>
        </p>
        <p><strong>Getting Started:</strong></p>
        <ol style="padding-left: 20px;">
          <li>Set up your company profile</li>
          <li>Add departments & designations</li>
          <li>Create shifts</li>
          <li>Add employees & assign shifts</li>
          <li>Run your first payroll</li>
        </ol>`,
        h.loginUrl,
        'Log In to WefikHR',
        h.logoUrl
      ),
    });
  }

  async sendEmployeeWelcomeEmail(opts: {
    to: string;
    workEmail?: string;
    orgName: string;
    employeeName: string;
    tempPassword?: string;
    loginUrl: string;
    logoUrl?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    const loginEmail = h.workEmail || h.to;
    await this.send({
      to: opts.to,
      subject: `Welcome to ${opts.orgName} on WefikHR`,
      html: this.getBaseTemplate(
        `<p style="font-size: 16px; margin-top: 0;">Dear ${h.employeeName},</p>
        <p>Welcome to the team!</p>
        <p>You have been registered on our official HR portal, WefikHR. Through this portal, you can log in to your employee account, apply for leave, view company notices and announcements, access important information and updates, raise any queries or clarify your doubts and etc.</p>
        <p>Please use the following credentials to log in:</p>
        <p style="background: #f8f9fa; padding: 15px; border-radius: 4px;">
          Portal: <a href="${h.loginUrl}">${h.loginUrl}</a><br>
          Email ID: <strong>${loginEmail}</strong><br>
          Password: <strong>${h.tempPassword || '*(Check with HR for password)*'}</strong>
        </p>
        <p>If you face any issues while accessing the portal or have any questions, please feel free to contact the HR team.</p>
        <p>We wish you a successful and rewarding journey with us.</p>
        <p style="margin-bottom: 0;">Best regards,<br>HR Team<br>${h.orgName}</p>`,
        h.loginUrl,
        'Log In to WefikHR',
        h.logoUrl
      ),
    });
  }

  async sendPasswordReset(opts: {
    to: string;
    name: string;
    resetToken: string;
    resetUrl: string;
    logoUrl?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: 'Reset your WefikHR password',
      html: this.getBaseTemplate(
        `<p style="font-size: 16px; margin-top: 0;"><strong>Reset your password</strong></p>
        <p>Hi ${h.name}, click the link below to reset your password. This link expires in 30 minutes.</p>
        <p>If you didn't request this, ignore this email.</p>`,
        h.resetUrl,
        'Reset Password',
        h.logoUrl
      ),
    });
  }

  async sendAdminPasswordReset(opts: {
    to: string;
    name: string;
    loginEmail: string;
    tempPassword: string;
    loginUrl: string;
    logoUrl?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: 'Your WefikHR password has been reset',
      html: this.getBaseTemplate(
        `<p style="font-size: 16px; margin-top: 0;"><strong>Password Reset Notice</strong></p>
        <p>Hi ${h.name},</p>
        <p>Your organization administrator has reset your password.</p>
        <p style="background: #f8f9fa; padding: 15px; border-radius: 4px;">
          Your login email is: <strong>${h.loginEmail}</strong><br/>
          Your new password is: <strong>${h.tempPassword}</strong>
        </p>`,
        h.loginUrl,
        'Log In to WefikHR',
        h.logoUrl
      ),
    });
  }

  async sendLeaveNotification(opts: {
    to: string;
    employeeName: string;
    dateStr: string;
    status: string;
    reason: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Leave Application: ${opts.employeeName}`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello!</h3>
        <p style="color: #4b5563; font-size: 15px;"><strong>${h.employeeName}</strong> has applied for leave.</p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Date: <strong>${h.dateStr}</strong></p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Status: <span style="color: #d97706; font-weight: 500;">${h.status}</span></p>
        <p style="color: #4b5563; font-size: 15px; line-height: 1.5; margin-top: 15px;">Reason for absence: ${h.reason}</p>`,
        h.actionUrl,
        'View Leave',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  async sendLeaveAppliedToEmployee(opts: {
    to: string;
    employeeName: string;
    dateStr: string;
    status: string;
    reason: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Leave Application Submitted`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello ${h.employeeName.toUpperCase()}!</h3>
        <p style="color: #4b5563; font-size: 15px;">Leave application applied.:-</p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Date: <strong>${h.dateStr}</strong></p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Status: <span style="color: #d97706; font-weight: 500;">${h.status}</span></p>
        <p style="color: #4b5563; font-size: 15px; line-height: 1.5; margin-top: 15px;">Reason for absence: ${h.reason}</p>`,
        h.actionUrl,
        'View Leave',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  async sendLeaveReviewedToEmployee(opts: {
    to: string;
    employeeName: string;
    dateStr: string;
    status: string;
    reason: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Leave Application ${opts.status}`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello ${h.employeeName.toUpperCase()}!</h3>
        <p style="color: #4b5563; font-size: 15px;">Your leave application has been <strong>${h.status}</strong>.</p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Date: <strong>${h.dateStr}</strong></p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Status: <span style="color: ${h.status === 'APPROVED' ? '#10b981' : '#ef4444'}; font-weight: 500;">${h.status}</span></p>
        <p style="color: #4b5563; font-size: 15px; line-height: 1.5; margin-top: 15px;">Reason for absence: ${h.reason}</p>`,
        h.actionUrl,
        'View Leave',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  async sendPayslipEmail(opts: {
    to: string;
    employeeName: string;
    month: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Salary Slip - ${opts.month}`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello ${h.employeeName.toUpperCase()}!</h3>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Your salary slip is updated to status: Paid</p>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Month - ${h.month}</p>`,
        h.actionUrl,
        'Go To Dashboard',
        h.logoUrl,
        true, // Add payslip specific footer
        h.companyName
      ),
    });
  }

  async sendExpenseEmail(opts: {
    to: string;
    employeeName: string;
    status: string;
    amount: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Expense Claim ${opts.status}`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello ${h.employeeName.toUpperCase()}!</h3>
        <p style="color: #4b5563; font-size: 15px; margin: 5px 0;">Your expense claim for ${h.amount} has been updated to status: ${h.status}</p>`,
        h.actionUrl,
        'Go To Dashboard',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  async sendBirthdayEmail(opts: {
    to: string;
    birthdayNames: string[];
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    const listHtml = h.birthdayNames.map((name, i) => `<li style="margin-bottom: 5px;">${name.toUpperCase()}</li>`).join('');

    await this.send({
      to: opts.to,
      subject: `Birthday Alert! 🎂`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello!</h3>
        <p style="color: #4b5563; font-size: 15px;">The following team members are celebrating their birthdays today</p>
        <ol style="color: #4b5563; font-size: 15px; padding-left: 20px;">
          ${listHtml}
        </ol>`,
        h.actionUrl,
        'Go to dashboard',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  async sendAnnouncementEmail(opts: {
    to: string;
    title: string;
    content: string;
    actionUrl: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: `Company Announcement: ${opts.title}`,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello!</h3>
        <p style="color: #4b5563; font-size: 15px; font-weight: bold;">${h.title}</p>
        <p style="color: #4b5563; font-size: 15px; white-space: pre-line;">${h.content}</p>`,
        h.actionUrl,
        'Go To Dashboard',
        h.logoUrl,
        false,
        h.companyName
      ),
    });
  }

  /** Learning notices (course due soon / overdue, certificate earned). Plain text in, escaped here. */
  async sendLearningEmail(opts: {
    to: string;
    name: string;
    subject: string;
    message: string;
    actionUrl: string;
    actionText: string;
    logoUrl?: string;
    companyName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: opts.subject,
      html: this.getBaseTemplate(
        `<h3 style="font-size: 18px; margin-top: 0; color: #1f2937;">Hello ${h.name}!</h3>
        <p style="color: #4b5563; font-size: 15px; line-height: 1.5; white-space: pre-line;">${h.message}</p>`,
        h.actionUrl,
        h.actionText,
        h.logoUrl,
        false,
        h.companyName,
      ),
    });
  }

  private getBaseTemplate(content: string, btnUrl?: string, btnText?: string, customLogoUrl?: string, isPayslip?: boolean, companyName?: string) {
    // Determine the frontend base URL dynamically from CORS_ORIGINS or fallback to localhost
    const baseUrl = process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001';

    let logoUrl = customLogoUrl;
    if (!logoUrl) {
      // Company logo when set, else the WefikHR logo served by the HR app (EMAIL_LOGO_URL overrides).
      logoUrl = process.env.EMAIL_LOGO_URL || `${process.env.FRONTEND_URL || baseUrl}/logo.png`;
    } else if (logoUrl.startsWith('/')) {
      // If the database has a relative upload path, we must make it absolute for emails!
      const apiUrl = process.env.API_URL || 'http://localhost:3000';
      logoUrl = `${apiUrl}${logoUrl}`;
    }

    const actionButton = btnUrl && btnText
      ? `<a href="${btnUrl}" style="display: inline-block; padding: 10px 24px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px;">${btnText}</a>`
      : `<a href="${baseUrl}" style="display: inline-block; padding: 10px 24px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px;">Go To Dashboard</a>`;

    const appText = isPayslip ? '<p style="color: #6b7280; font-size: 14px; margin-bottom: 20px;">Thank you for using our application!</p>' : '';
    const linkHelpText = isPayslip && btnUrl ? `<div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 13px;">If you're experiencing difficulties with clicking the "${btnText || 'Go To Dashboard'}" button, kindly copy and paste the URL below into your web browser: <a href="${btnUrl}" style="color: #2563eb; text-decoration: none;">${btnUrl}</a></div>` : '';

    const displayCompanyName = companyName || 'WefikHR';

    return `
      <div style="background-color: #f3f4f6; padding: 24px 12px; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #374151;">
        <div style="max-width: 600px; margin: 0 auto;">
          <div style="text-align: center; margin-bottom: 24px;">
            <img src="${logoUrl}" alt="Company Logo" style="width: 60px; height: 60px; border-radius: 50%; object-fit: cover; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);" onerror="this.style.display='none'" />
          </div>
          <div style="background-color: #ffffff; padding: 28px 20px; border-radius: 8px; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06);">
            ${content}
            <div style="text-align: center; margin-top: 35px; margin-bottom: 20px;">
              ${actionButton}
            </div>
            ${appText}
            <div style="margin-top: 40px; color: #6b7280; font-size: 14px;">
              <p style="margin: 0;">Regards,</p>
              <p style="margin: 5px 0 0 0;">${displayCompanyName}</p>
            </div>
            ${linkHelpText}
          </div>
          <div style="text-align: center; margin-top: 20px; color: #9ca3af; font-size: 12px;">
            &copy; ${new Date().getFullYear()} ${displayCompanyName}
          </div>
        </div>
      </div>
    `;
  }

  async sendPasswordResetEmail(opts: {
    to: string;
    resetUrl: string;
    employeeName?: string;
  }) {
    const h = escapeHtmlFields(opts); // user text is never trusted as HTML
    await this.send({
      to: opts.to,
      subject: 'Reset Your WefikHR Password',
      html: this.getBaseTemplate(
        `<p style="font-size: 16px; margin-top: 0;">Hello${h.employeeName ? ` ${h.employeeName}` : ''},</p>
        <p>We received a request to reset the password for your WefikHR account.</p>
        <p>Please click the button below to reset your password. This link will expire in 30 minutes.</p>
        <p style="color: #6b7280; font-size: 13px;">If you did not request a password reset, you can safely ignore this email.</p>`,
        h.resetUrl,
        'Reset Password',
      ),
    });
  }
}


const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function escapeHtml(v: string): string {
  return String(v).replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}
/** Copy of the options with every string (and string array item) HTML-escaped. */
export function escapeHtmlFields<T extends Record<string, any>>(opts: T): T {
  const out: any = {};
  for (const [k, v] of Object.entries(opts)) {
    out[k] = typeof v === 'string' ? escapeHtml(v) : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? escapeHtml(x) : x)) : v;
  }
  return out;
}
