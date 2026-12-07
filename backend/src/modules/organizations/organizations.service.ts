import { cleanEmployeeCodePrefix, employeeCodePrefix } from '../../common/employee-code';
import { isEmailTaken } from '../../common/security/user-email';
import { getPlan, getPlanStatus, PLANS, isWithinLimit } from '../../common/plans/plans.config';
import { EmailService } from '../email/email.service';
import { RbacService } from '../rbac/rbac.service';
import { OnboardingService } from './onboarding.service';
import { Injectable, NotFoundException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private emailService: EmailService,
    private onboardingService: OnboardingService,
    private rbacService: RbacService,
  ) {}

  async checkSlug(slug: string) {
    if (!slug) return { available: false };
    const existing = await this.prisma.organization.findUnique({ where: { slug } });
    return { available: !existing };
  }

  async create(dto: CreateOrganizationDto) {
    const existing = await this.prisma.organization.findUnique({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException('Organization slug already taken');

    // Check the admin account before creating anything, so a clash cannot leave an org without an admin.
    const emailTaken = await isEmailTaken(this.prisma, dto.adminEmail);
    if (emailTaken) throw new ConflictException('User with this email already exists');

    // Organization + admin together: both are created or neither is.
    const { org, admin } = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: dto.name, slug: dto.slug, industry: dto.industry,
          size: dto.size, domain: dto.domain,
          plan: dto.plan ?? 'STARTER',
          employeeLimit: dto.plan === 'GROWTH' ? 100 : dto.plan === 'ENTERPRISE' ? 0 : 25,
        },
      });
      // The Super Admin chose this password, so the admin must change it at first sign-in.
      const admin = await this.authService.createOrgAdmin(org.id, dto.adminEmail, dto.adminPassword, { db: tx, mustChangePass: true });
      return { org, admin };
    });

    // Seed default departments, shifts, leave policies + default RBAC roles.
    // Seeding failures are logged, not fatal: the org is usable and HR can add these by hand.
    await this.onboardingService.seedDefaults(org.id);
    try {
      await this.rbacService.seedDefaultRoles(org.id);
    } catch (e) {
      this.logger.error(`Default roles not seeded for org ${org.id}: ${(e as Error).message}`);
    }

    // Send invite email (fire-and-forget)
    const loginUrl = `${process.env.FRONTEND_URL ?? 'http://localhost:3001'}/login`;
    this.emailService.sendOrgAdminInvite({
      to: dto.adminEmail,
      orgName: org.name,
      tempPassword: dto.adminPassword,
      loginUrl,
      logoUrl: org.logoUrl ?? undefined,
    }).catch(() => {});

    return {
      organization: org,
      admin: { id: admin.id, email: admin.email, role: admin.role },
      message: `Organization created. Invite email sent to ${dto.adminEmail}.`,
    };
  }

  async findAll(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.organization.findMany({
        skip, take: limit,
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { employees: true } } },
      }),
      this.prisma.organization.count(),
    ]);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: { _count: { select: { employees: true, departments: true } } },
    });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async update(id: string, dto: UpdateOrganizationDto) {
    await this.findOne(id);
    return this.prisma.organization.update({ where: { id }, data: dto });
  }


  async getMyOrg(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true, name: true, slug: true, logoUrl: true, industry: true,
        address: true, city: true, state: true, country: true, pincode: true,
        phone: true, email: true, website: true,
        cinNumber: true, gstNumber: true, panNumber: true,
        epfNumber: true, esiNumber: true, settings: true,
        _count: { select: { employees: true } },
      },
    });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async updateMyOrg(orgId: string, data: any) {
    const allowed = [
      'name','logoUrl','industry','address','city','state','country','pincode',
      'phone','email','website','cinNumber','gstNumber','panNumber','epfNumber','esiNumber',
    ];
    const clean: any = {};
    for (const key of allowed) {
      if (data[key] !== undefined) clean[key] = data[key];
    }
    return this.prisma.organization.update({ where: { id: orgId }, data: clean });
  }

  async updateSettings(orgId: string, settings: Record<string, any>) {
    const org = await this.findOne(orgId);
    const current = (org.settings as Record<string, any>) || {};
    const merged = { ...current, ...settings };
    if ('employeeCodePrefix' in (settings ?? {})) merged.employeeCodePrefix = cleanEmployeeCodePrefix(settings.employeeCodePrefix);
    return this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: merged },
      select: { id: true, settings: true },
    });
  }

  async getSettings(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, settings: true },
    });
    if (!org) throw new NotFoundException('Organization not found');
    // Return settings with defaults
    const settings = (org.settings as Record<string, any>) || {};
    return {
      ...org,
      settings: {
        requireShiftForCheckIn: true,    // default: shift required for check-in
        allowSelfCheckIn: true,           // default: employees can check in
        ...settings,
        employeeCodePrefix: employeeCodePrefix(settings),
      },
    };
  }

  async toggleActive(id: string) {
    const org = await this.findOne(id);
    return this.prisma.organization.update({ where: { id }, data: { active: !org.active } });
  }

  async deleteOrg(id: string) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    // Delete in correct order to avoid FK constraint errors
    // 1. Nullify orgId on Users first (so they can be deleted), then delete them
    const users = await this.prisma.user.findMany({ where: { orgId: id }, select: { id: true } });
    const userIds = users.map(u => u.id);

    if (userIds.length) {
      // Delete refresh tokens first
      await this.prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      // Delete users
      await this.prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    // 2. Delete the org (cascades: employees, departments, designations, shifts,
    //    attendance, leaves, payroll, etc. via onDelete: Cascade in schema)
    await this.prisma.organization.delete({ where: { id } });
    return { message: `Organization "${org.name}" and all associated data deleted` };
  }

  async reseedOrg(id: string) {
    await this.onboardingService.seedDefaults(id);
    return { message: 'Default data re-seeded' };
  }

  async getChecklist(orgId: string) {
    return this.onboardingService.getChecklist(orgId);
  }

  async completeChecklistStep(orgId: string, step: any) {
    await this.onboardingService.completeStep(orgId, step);
    return this.onboardingService.getChecklist(orgId);
  }

  // ── Plan Management (Super Admin) ──────────────────────────────────────────

  async updatePlan(id: string, dto: any) {
    const org = await this.prisma.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Organization not found');

    const plan = dto.plan?.toUpperCase() ?? org.plan;
    const planConfig = getPlan(plan);
    // Use plan default limit unless custom override provided
    const employeeLimit = dto.employeeLimit !== undefined
      ? dto.employeeLimit
      : planConfig.employeeLimit;

    return this.prisma.organization.update({
      where: { id },
      data: {
        plan,
        employeeLimit,
        planExpiresAt: dto.planExpiresAt ? new Date(dto.planExpiresAt) : undefined,
        trialEndsAt:   dto.trialEndsAt   ? new Date(dto.trialEndsAt)   : undefined,
        billingEmail:  dto.billingEmail,
        notes:         dto.notes,
      },
    });
  }

  async getPlanInfo(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true, name: true, plan: true, employeeLimit: true,
        planExpiresAt: true, trialEndsAt: true, active: true, billingEmail: true,
        _count: { select: { employees: true } },
      },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const planConfig = getPlan(org.plan);
    const planStatus = getPlanStatus(org);
    const employeeCount = org._count.employees;
    const limit = org.employeeLimit ?? planConfig.employeeLimit;

    return {
      plan: org.plan,
      planConfig,
      planStatus,
      employeeCount,
      employeeLimit: limit,
      employeeLimitPct: limit > 0 ? Math.round(employeeCount / limit * 100) : 0,
      canAddEmployee: limit === 0 || employeeCount < limit,
      features: planConfig.features,
      planExpiresAt: org.planExpiresAt,
      trialEndsAt: org.trialEndsAt,
      billingEmail: org.billingEmail,
    };
  }

  async getOrgsWithPlanOverview() {
    const orgs = await this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, name: true, plan: true, employeeLimit: true, active: true,
        planExpiresAt: true, trialEndsAt: true, billingEmail: true, notes: true,
        createdAt: true,
        _count: { select: { employees: true } },
      },
    });

    return orgs.map(org => {
      const planStatus = getPlanStatus(org);
      return {
        ...org,
        employeeCount: org._count.employees,
        planStatus,
        planConfig: getPlan(org.plan),
      };
    });
  }

  async getWorkPolicy(orgId: string) {
    let policy = await this.prisma.workPolicy.findUnique({
      where: { orgId },
    });

    if (!policy) {
      policy = await this.prisma.workPolicy.create({
        data: {
          orgId,
          preset: 'FIVE_DAY',
          workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
          weekendType: 'SATURDAY_SUNDAY',
          offSaturdays: [1, 2, 3, 4, 5],
        },
      });
    }

    return policy;
  }

  async updateWorkPolicy(orgId: string, dto: any) {
    return this.prisma.workPolicy.upsert({
      where: { orgId },
      update: {
        ...(dto.preset !== undefined && { preset: dto.preset }),
        ...(dto.workingDays !== undefined && { workingDays: dto.workingDays }),
        ...(dto.weekendType !== undefined && { weekendType: dto.weekendType }),
        ...(dto.offSaturdays !== undefined && { offSaturdays: dto.offSaturdays }),
      },
      create: {
        orgId,
        preset: dto.preset || 'FIVE_DAY',
        workingDays: dto.workingDays || ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
        weekendType: dto.weekendType || 'SATURDAY_SUNDAY',
        offSaturdays: dto.offSaturdays || [1, 2, 3, 4, 5],
      },
    });
  }

  async getSpecialWorkingDays(orgId: string, year?: number) {
    const y = year || new Date().getFullYear();
    const from = new Date(`${y}-01-01`);
    const to = new Date(`${y}-12-31T23:59:59.999Z`);

    return this.prisma.specialWorkingDay.findMany({
      where: { orgId, date: { gte: from, lte: to } },
      orderBy: { date: 'asc' },
    });
  }

  async createSpecialWorkingDay(orgId: string, dto: { date: string; title: string; description?: string }, createdById?: string) {
    const dateObj = new Date(dto.date);
    const dateOnly = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));

    const existing = await this.prisma.specialWorkingDay.findUnique({
      where: { orgId_date: { orgId, date: dateOnly } },
    });

    if (existing) {
      return this.prisma.specialWorkingDay.update({
        where: { id: existing.id },
        data: { title: dto.title, description: dto.description, createdById },
      });
    }

    return this.prisma.specialWorkingDay.create({
      data: {
        orgId,
        date: dateOnly,
        title: dto.title,
        description: dto.description,
        createdById,
      },
    });
  }

  async deleteSpecialWorkingDay(orgId: string, id: string) {
    const record = await this.prisma.specialWorkingDay.findFirst({
      where: { id, orgId },
    });
    if (!record) throw new NotFoundException('Special working day not found');

    return this.prisma.specialWorkingDay.delete({
      where: { id },
    });
  }
}