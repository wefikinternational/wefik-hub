import { LOCKOUT, hashRefreshToken, lockedError } from './session-security';
import { assertPasswordPolicy } from '../../common/security/password-policy';
import { findUserByEmail, isEmailTaken, normalizeEmail } from '../../common/security/user-email';
import {
  Injectable, UnauthorizedException, BadRequestException,
  ConflictException, ForbiddenException, NotFoundException, Inject, forwardRef, HttpException, HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { LoginDto } from './dto/login.dto';
import { Role } from '@prisma/client';

import * as crypto from 'crypto';
import { EmailService } from '../email/email.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';

export const ACCESS_DEFAULT = '1d';

export const REFRESH_DEFAULT = '30d';
const BLOCKED_EMPLOYEE_STATUSES = ['INACTIVE', 'SEPARATED', 'EXITED'];
/** Compared against when the email is unknown, so both paths take the same time. */
const DUMMY_HASH = bcrypt.hashSync('wefikhr-timing-placeholder', 10);

/** '15m' | '1d' | '30d' | '3600' -> seconds (null if unparseable). */
export function durationToSeconds(v: string | number): number | null {
  if (typeof v === 'number') return v;
  const m = String(v).trim().match(/^(\d+)\s*(s|m|h|d|w)?$/i);
  if (!m) return null;
  const mult = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[(m[2] || 's').toLowerCase()];
  return Number(m[1]) * mult;
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
    private emailService: EmailService,
    @Inject(forwardRef(() => NotificationsGateway))
    private notificationsGateway: NotificationsGateway,
  ) { }

  private async getEffectiveRole(user: any): Promise<Role> {
    if (user.role !== 'EMPLOYEE') return user.role;
    const customRoleAssignment = await this.prisma.userCustomRole.findUnique({
      where: { userId_orgId: { userId: user.id, orgId: user.orgId } },
      include: { customRole: true }
    });
    if (customRoleAssignment?.customRole) {
      const PRESET_MAPPING: Record<string, string> = {
        'HR Manager': 'HR_MANAGER',
        'Reporting Manager': 'REPORTING_MANAGER',
        'Leave Administrator': 'LEAVE_ADMIN',
        'Payroll Executive': 'PAYROLL_EXECUTIVE',
        'Read Only': 'READ_ONLY',
      };
      const presetName = PRESET_MAPPING[customRoleAssignment.customRole.name];
      if (presetName) return presetName as Role;
    }
    return user.role;
  }

  async login(dto: LoginDto) {
    const user: any = await findUserByEmail(this.prisma, dto.email, {
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true, department: { select: { id: true, name: true } } } } },
    });

    // A locked account is refused before the password is checked (guessing on stops counting).
    if (user?.lockedUntil && user.lockedUntil > new Date()) throw lockedError(user.lockedUntil);

    // Same message for every failure, so the login form does not reveal which emails exist.
    const isValid = user ? await bcrypt.compare(dto.password, user.passwordHash) : await bcrypt.compare(dto.password, DUMMY_HASH);
    if (user && !isValid) await this.recordFailedLogin(user.id);
    if (!user || !isValid) throw new UnauthorizedException('Invalid email or password');
    if (!user.active || !(await this.employeeMaySignIn(user.id))) {
      throw new UnauthorizedException('This account is disabled. Contact your HR team.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null },
    });

    const effectiveRole = await this.getEffectiveRole(user);
    const tokens = await this.generateTokens(user.id, user.email, effectiveRole, user.orgId);

    return {
      user: {
        id: user.id,
        email: user.email,
        role: effectiveRole,
        orgId: user.orgId,
        name: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email,
        employeeCode: user.employee?.employeeCode,
        employeeId: user.employee?.id,
        profilePhoto: user.employee?.profilePhoto,
        department: user.employee?.department,
        mustChangePass: user.mustChangePass ?? false,
        emailPreferences: user.emailPreferences,
      },
      ...tokens,
    };
  }

  async refreshToken(token: string) {
    if (!token) throw new UnauthorizedException('Refresh token invalid or expired');
    // Stored hashed; rows created before hashing hold the raw value and still work once (then rotate).
    const stored =
      (await this.prisma.refreshToken.findUnique({ where: { token: hashRefreshToken(token) }, include: { user: true } })) ??
      (await this.prisma.refreshToken.findUnique({ where: { token }, include: { user: true } }));

    if (!stored || stored.expiresAt < new Date() || !stored.user?.active || !(await this.employeeMaySignIn(stored.userId))) {
      if (stored) {
        await this.prisma.refreshToken.deleteMany({ where: { id: stored.id } }).catch(() => {});
      }
      throw new UnauthorizedException('Refresh token invalid or expired');
    }

    // Use deleteMany to safely handle concurrent requests without throwing P2025 errors
    await this.prisma.refreshToken.deleteMany({ where: { id: stored.id } });
    
    const effectiveRole = await this.getEffectiveRole(stored.user);
    return this.generateTokens(stored.user.id, stored.user.email, effectiveRole, stored.user.orgId);
  }

  // ── HR app → LMS hand-off (docs/LMS-PLAN.md §2) ──────────────────────────
  // Tokens live in localStorage per origin, so hr.wefik.in cannot share them with
  // lms.wefik.in. The HR app asks for a single-use code (60 s, stored as SHA-256)
  // and opens the LMS with it; the LMS swaps it for its own token pair.

  async createLmsHandoffCode(userId: string) {
    await this.assertLmsAccess(userId);
    const code = crypto.randomBytes(32).toString('base64url');
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    await this.prisma.lmsHandoffCode.deleteMany({
      where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] },
    });
    await this.prisma.lmsHandoffCode.create({
      data: { userId, codeHash, expiresAt: new Date(Date.now() + 60_000) },
    });
    const lmsUrl = (process.env.LMS_URL || 'http://localhost:3002').replace(/\/$/, '');
    return { code, lmsUrl, expiresIn: 60 };
  }

  async exchangeLmsHandoffCode(code: string) {
    if (!code || typeof code !== 'string' || code.length > 200) throw new UnauthorizedException('Invalid code');
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const row = await this.prisma.lmsHandoffCode.findUnique({ where: { codeHash } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw new UnauthorizedException('Link expired. Open the LMS again from the HR app.');
    // Single use even under concurrent requests.
    const claimed = await this.prisma.lmsHandoffCode.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new UnauthorizedException('Link already used');

    const user = await this.assertLmsAccess(row.userId);
    const effectiveRole = await this.getEffectiveRole(user);
    const tokens = await this.generateTokens(user.id, user.email, effectiveRole, user.orgId);
    return {
      user: {
        id: user.id,
        email: user.email,
        role: effectiveRole,
        orgId: user.orgId,
        name: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email,
        employeeId: user.employee?.id,
        employeeCode: user.employee?.employeeCode,
        profilePhoto: user.employee?.profilePhoto,
      },
      ...tokens,
    };
  }

  /** LMS access: active user, linked employee, not exited / separated. */
  private async assertLmsAccess(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true, status: true } } },
    });
    if (!user || !user.active) throw new UnauthorizedException('Account inactive');
    if (!user.employee) throw new BadRequestException('Learning is available to employees only');
    if (['EXITED', 'SEPARATED'].includes(user.employee.status)) throw new UnauthorizedException('Your learning access has ended');
    return user;
  }

  /**
   * Logout from a (possibly expired) access token: only a token with a valid
   * signature counts. Falls back to deleting just the given refresh token.
   */
  async logoutWithToken(accessToken: string, refreshToken?: string) {
    if (accessToken && !accessToken.startsWith('wfk_live_')) {
      try {
        const payload: any = this.jwtService.verify(accessToken, { ignoreExpiration: true });
        if (payload?.sub) {
          await this.logout(payload.sub);
          return;
        }
      } catch { /* bad signature: fall through */ }
    }
    if (refreshToken) await this.prisma.refreshToken.deleteMany({ where: { token: { in: [hashRefreshToken(refreshToken), refreshToken] } } });
  }

  async logout(userId: string) {
    await this.prisma.refreshToken.deleteMany({ where: { userId } });
    return { message: 'Logged out successfully' };
  }



  async createSuperAdmin(email: string, password: string) {
    const anyAdmin = await this.prisma.user.findFirst({ where: { role: Role.SUPER_ADMIN }, select: { id: true } });
    if (anyAdmin) throw new ForbiddenException('Setup is already complete');
    email = normalizeEmail(email);
    if (await isEmailTaken(this.prisma, email)) throw new ConflictException('User already exists');

    const hash = await bcrypt.hash(password, 12);
    const user = await this.prisma.user.create({
      data: { email, passwordHash: hash, role: Role.SUPER_ADMIN },
    });
    return { id: user.id, email: user.email, role: user.role };
  }

  /**
   * Change your own sign-in email. Only for logins without an employee record (Super Admin, and
   * org admins created without one): an employee's work email is managed by HR on the profile.
   * Needs the current password; every other session is signed out and this one gets new tokens.
   */
  async changeEmail(userId: string, currentPassword: string, newEmail: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { employee: { select: { id: true } } } });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.employee) throw new ForbiddenException('Your work email is managed by HR. Ask them to change it on your profile.');
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new UnauthorizedException('Current password is incorrect');
    const email = normalizeEmail(newEmail);
    if (email === normalizeEmail(user.email)) throw new BadRequestException('This is already your sign-in email');
    if (await isEmailTaken(this.prisma, email, user.id)) throw new ConflictException('Another account already uses this email');

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { email } }),
      this.prisma.refreshToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.deleteMany({ where: { email: user.email } }),
    ]);
    const tokens = await this.generateTokens(user.id, email, await this.getEffectiveRole(user), user.orgId);
    return { email, ...tokens };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Current password is incorrect');

    assertPasswordPolicy(newPassword);
    if (await bcrypt.compare(newPassword, user.passwordHash)) throw new BadRequestException('The new password must be different from the current one');

    const hash = await bcrypt.hash(newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hash, mustChangePass: false },
    });
    return { message: 'Password changed successfully' };
  }

  /**
   * `db` lets a caller run this inside its own transaction; `mustChangePass` is set when
   * someone else chose the password (e.g. Super Admin creating an org).
   */
  async createOrgAdmin(orgId: string, email: string, password: string, opts: { db?: any; mustChangePass?: boolean } = {}) {
    const db = opts.db ?? this.prisma;
    email = normalizeEmail(email);
    if (await isEmailTaken(db, email)) throw new ConflictException('User with this email already exists');
    assertPasswordPolicy(password);
    const hash = await bcrypt.hash(password, 12);
    return db.user.create({
      data: { email, passwordHash: hash, role: Role.ORG_ADMIN, orgId, mustChangePass: !!opts.mustChangePass },
    });
  }

  /** Accounts made by HR get a password someone else chose, so it must be changed at first sign-in. */
  async createUser(orgId: string, email: string, password: string, role: Role = Role.EMPLOYEE, mustChangePass = true) {
    email = normalizeEmail(email);
    if (await isEmailTaken(this.prisma, email)) throw new ConflictException('User with this email already exists');
    assertPasswordPolicy(password);
    const hash = await bcrypt.hash(password, 12);
    return this.prisma.user.create({
      data: { email, passwordHash: hash, role, orgId, mustChangePass },
    });
  }

  /**
   * Counts a wrong password; at LOCKOUT.maxFailures in a row the account is locked for LOCKOUT.minutes
   * (works across IPs, unlike the per-IP rate limit). The increment is atomic, so parallel guesses count.
   */
  private async recordFailedLogin(userId: string) {
    const u = await this.prisma.user.update({ where: { id: userId }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    if (u.failedLogins >= LOCKOUT.maxFailures) {
      const until = new Date(Date.now() + LOCKOUT.minutes * 60_000);
      await this.prisma.user.update({ where: { id: userId }, data: { lockedUntil: until, failedLogins: 0 } });
      throw lockedError(until);
    }
  }

  /** Employees who have left (or are marked inactive) cannot sign in or refresh. */
  private async employeeMaySignIn(userId: string): Promise<boolean> {
    const emp = await this.prisma.employee.findFirst({ where: { userId }, select: { status: true } });
    return !emp || !BLOCKED_EMPLOYEE_STATUSES.includes(String(emp.status));
  }

  private async generateTokens(userId: string, email: string, role: Role, orgId: string | null) {
    const payload = { sub: userId, email, role, orgId };
    const accessExpiry = this.config.get<string>('JWT_ACCESS_EXPIRY') || ACCESS_DEFAULT;
    const accessToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_SECRET'),
      expiresIn: accessExpiry as any,
    });

    const refreshSeconds = durationToSeconds(this.config.get<string>('JWT_REFRESH_EXPIRY') || REFRESH_DEFAULT) ?? 30 * 86400;
    const refreshToken = uuidv4();
    const expiresAt = new Date(Date.now() + refreshSeconds * 1000);

    await this.prisma.refreshToken.create({
      data: { userId, token: hashRefreshToken(refreshToken), expiresAt },
    });

    return { accessToken, refreshToken, expiresIn: durationToSeconds(accessExpiry) ?? 86400, refreshExpiresIn: refreshSeconds };
  }

  async updatePreferences(userId: string, preferences: any) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { emailPreferences: true } });
    const currentPrefs = user?.emailPreferences && typeof user.emailPreferences === 'object' ? user.emailPreferences : {};
    const updatedPrefs = { ...currentPrefs, ...preferences };
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailPreferences: updatedPrefs },
    });
    return updatedPrefs;
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.toLowerCase().trim();

    // Reject if the email provided is a personal email address of an employee
    const employeeWithPersonalEmail = await this.prisma.employee.findFirst({
      where: { personalEmail: { equals: normalizedEmail, mode: 'insensitive' } },
    });

    // Same answer whether or not the address exists (no account enumeration).
    const generic = { message: 'If this work email has an active account, reset instructions have been sent to it.' };
    if (employeeWithPersonalEmail) return generic;

    const user: any = await findUserByEmail(this.prisma, normalizedEmail, {
      include: { employee: { select: { firstName: true } } },
    });

    if (!user || !user.active || !(await this.employeeMaySignIn(user.id))) return generic;
    // The reset token is tied to the address exactly as stored on the login.
    const storedEmail: string = user.email;

    // One email every two minutes per account, so nobody can flood an inbox.
    const recent = await this.prisma.passwordResetToken.findFirst({
      where: { email: storedEmail, createdAt: { gt: new Date(Date.now() - 2 * 60 * 1000) } },
      select: { id: true },
    });
    if (recent) return generic;

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await this.prisma.passwordResetToken.deleteMany({
      where: { email: storedEmail },
    }).catch(() => {});

    await this.prisma.passwordResetToken.create({
      data: {
        email: storedEmail,
        token,
        expiresAt,
      },
    });

    const frontendUrl = process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001';
    const resetUrl = `${frontendUrl}/reset-password?token=${token}`;

    // Not awaited: a slower answer would reveal that the account exists. Failures are logged by the service.
    void this.emailService.sendPasswordResetEmail({
      to: storedEmail,
      resetUrl,
      employeeName: user.employee?.firstName,
    });

    return generic;
  }

  async resetPassword(token: string, newPassword: string) {
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
      throw new BadRequestException('Password reset token is invalid or has expired.');
    }

    assertPasswordPolicy(newPassword);

    const user = await this.prisma.user.findUnique({
      where: { email: resetRecord.email },
    });

    if (!user) {
      throw new BadRequestException('User not found.');
    }

    const hash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hash, mustChangePass: false, failedLogins: 0, lockedUntil: null },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: user.id },
      }),
    ]);

    // Emit real-time force logout to all connected devices for this user via Socket
    this.notificationsGateway.sendForceLogout(user.id, 'Your password was changed. Please sign in again.');

    return { message: 'Password has been reset successfully. You can now sign in.' };
  }
}
