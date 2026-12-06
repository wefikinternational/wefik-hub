import { assertEmployeesInOrg } from '../../common/tenant/tenant.util';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSalaryStructureDto } from './dto/salary-structure.dto';
import { CreateSalaryTemplateDto } from './dto/salary-template.dto';
import { UpdatePfSettingsDto } from './dto/pf-settings.dto';
import { UpdateLateDeductionPolicyDto } from './dto/late-deduction.dto';
import { UpdateMinHoursPolicyDto } from './dto/min-hours.dto';
import { UpdateStrictAttendancePolicyDto } from './dto/strict-attendance.dto';
import { UpdateUnapprovedLeavePolicyDto } from './dto/unapproved-leave-policy.dto';
import { RunPayrollDto } from './dto/run-payroll.dto';
import { RunPayrollV2Dto } from './dto/run-payroll-v2.dto';

import { calculateSalary, DEFAULT_COMPONENTS, CalcResult, calcProfTax } from './salary-calculator';
import { SalaryEngineService } from './salary-engine.service';
import { SalaryMigrationService } from './salary-migration.service';

@Injectable()
export class PayrollService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private emailService: EmailService,
    private salaryEngine: SalaryEngineService,
    private salaryMigration: SalaryMigrationService,
    // private salaryService: SalaryService,
  ) { }

  private roundFinal(n: number) { return Math.round(n * 100) / 100; }

  // ── Salary Templates ────────────────────────────────────────────────────────

  async createTemplate(orgId: string, dto: CreateSalaryTemplateDto) {
    const type = dto.templateType ?? 'FULL_TIME_NO_PF';
    const defaults = DEFAULT_COMPONENTS[type] ?? DEFAULT_COMPONENTS.FULL_TIME_NO_PF;

    const template = await this.prisma.salaryTemplate.create({
      data: {
        orgId, name: dto.name, description: dto.description,
        templateType: type,
        pfEnabled: dto.pfEnabled ?? (type === 'FULL_TIME_PF'),
        esiEnabled: dto.esiEnabled ?? (type === 'FULL_TIME_PF'),
        profTaxEnabled: dto.profTaxEnabled ?? (type !== 'CONTRACTUAL' && type !== 'INTERNSHIP'),
      },
    });

    // Create default components (or custom ones from dto)
    const comps = dto.components?.length ? dto.components : defaults;
    await this.prisma.salaryComponent.createMany({
      data: comps.map((c, i) => ({
        templateId: template.id,
        name: c.name!,
        code: c.code!,
        componentType: c.componentType!,
        calcType: c.calcType!,
        calcValue: c.calcValue ?? 0,
        sortOrder: c.sortOrder ?? i,
        isActive: c.isActive ?? true,
        isMandatory: c.isMandatory ?? false,
        showInPayslip: c.showInPayslip ?? true,
        includeInPFWage: c.includeInPFWage ?? false,
        includeInESIWage: c.includeInESIWage ?? false,
      })),
    });

    return this.getTemplate(template.id, orgId);
  }

  async getTemplate(id: string, orgId: string) {
    const t = await this.prisma.salaryTemplate.findFirst({
      where: { id, orgId },
      include: {
        components: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        _count: { select: { structures: true } },
      },
    });
    if (!t) throw new NotFoundException('Template not found');
    return t;
  }

  async getTemplates(orgId: string) {
    return this.prisma.salaryTemplate.findMany({
      where: { orgId },
      include: {
        components: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        _count: { select: { structures: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async updateTemplate(id: string, orgId: string, dto: Partial<CreateSalaryTemplateDto>) {
    const t = await this.prisma.salaryTemplate.findFirst({ where: { id, orgId } });
    if (!t) throw new NotFoundException('Template not found');

    // Update template settings
    const { components, ...settings } = dto;
    await this.prisma.salaryTemplate.update({ where: { id }, data: settings });

    // Sync components if provided
    if (components?.length) {
      // Delete non-mandatory components, upsert all provided
      await this.prisma.salaryComponent.deleteMany({
        where: { templateId: id, isMandatory: false },
      });
      // Only ids that already belong to this template may be updated in place;
      // any other id (e.g. another org's component) is created as a new row.
      const ownIds = new Set(
        (await this.prisma.salaryComponent.findMany({ where: { templateId: id }, select: { id: true } })).map((x) => x.id),
      );
      for (const c of components) {
        if (c.id && !ownIds.has(c.id)) {
          await this.prisma.salaryComponent.create({ data: { ...c, templateId: id, id: undefined } });
        } else if (c.id) {
          await this.prisma.salaryComponent.upsert({
            where: { id: c.id },
            update: { ...c, templateId: id },
            create: { ...c, templateId: id, id: c.id },
          });
        } else {
          await this.prisma.salaryComponent.create({
            data: { ...c, templateId: id, id: undefined },
          });
        }
      }
    }

    return this.getTemplate(id, orgId);
  }

  /** Throws 404 unless every id is an employee of this org. */
  assertEmployeesInOrg(orgId: string, ids: (string | null | undefined)[]) {
    return assertEmployeesInOrg(this.prisma, orgId, ids);
  }

  async deleteTemplate(id: string, orgId: string) {
    const own = await this.prisma.salaryTemplate.findFirst({ where: { id, orgId }, select: { id: true } });
    if (!own) throw new NotFoundException('Template not found');
    const count = await this.prisma.salaryStructure.count({ where: { templateId: id } });
    if (count > 0) throw new BadRequestException(`Cannot delete — ${count} employees use this template`);
    await this.prisma.salaryTemplate.delete({ where: { id } });
    return { message: 'Template deleted' };
  }

  async previewCtc(ctcAnnual: number, templateId: string, orgId: string, pfOptIn = true, vpf = 0, esiOptIn = true) {
    const template = await this.prisma.salaryTemplate.findFirst({
      where: { id: templateId, orgId },
      include: {
        components: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });

    if (!template) throw new NotFoundException('Template not found');

    if (template.versions?.length && template.versions[0].items?.length) {
      const vItems = template.versions[0].items;
      const calcItems = vItems.map((i) => ({
        componentId: i.componentMasterId || undefined,
        code: i.code,
        name: i.name,
        type: i.type,
        calcType: i.calcType,
        value: Number(i.value),
        basisComponentId: i.basisComponentId || undefined,
        formula: i.formula || undefined,
        taxable: i.taxable,
        includeInPFWage: i.includeInPFWage,
        includeInESIWage: i.includeInESIWage,
        statutoryType: i.statutoryType || undefined,
        sortOrder: i.sortOrder,
        showInPayslip: i.showInPayslip,
      }));

      const engineRes = this.salaryEngine.calculateSalary(
        ctcAnnual,
        calcItems,
        {
          pfEnabled: template.pfEnabled,
          esiEnabled: template.esiEnabled,
          profTaxEnabled: template.profTaxEnabled,
        },
        1.0,
        vpf,
      );

      const components = engineRes.items.map((it) => ({
        code: it.code,
        name: it.name,
        type: it.type === 'EMPLOYEE_DEDUCTION' || it.type === 'CTC_DEDUCTION' ? 'DEDUCTION' : it.type,
        amount: it.fullMonthlyAmount,
      }));

      const basicItem = engineRes.items.find((i) => i.code.toLowerCase().includes('basic'))?.fullMonthlyAmount || 0;
      const hraItem = engineRes.items.find((i) => i.code.toLowerCase() === 'hra')?.fullMonthlyAmount || 0;
      const conveyanceItem = engineRes.items.find((i) => i.type === 'EARNING' && (i.code.toLowerCase().includes('conveyance') || i.code.toLowerCase() === 'ta' || i.code.toLowerCase() === 'ca'))?.fullMonthlyAmount || 0;
      const medicalItem = engineRes.items.find((i) => i.code.toLowerCase().includes('medical'))?.fullMonthlyAmount || 0;
      const specialItem = engineRes.items.find((i) => i.code.toLowerCase().includes('special'))?.fullMonthlyAmount || 0;

      return {
        ctcAnnual,
        monthly: this.roundFinal(ctcAnnual / 12),
        gross: engineRes.grossEarnings,
        basic: basicItem,
        hra: hraItem,
        conveyance: conveyanceItem,
        medicalAllow: medicalItem,
        specialAllow: specialItem,
        pfEmployee: engineRes.employeePf,
        esiEmployee: engineRes.employeeEsi,
        profTax: engineRes.profTax,
        inHandSalary: engineRes.netPay,
        components,
      };
    }

    const result = calculateSalary(ctcAnnual, template.components as any, template, pfOptIn, vpf);
    return { ctcAnnual, monthly: this.roundFinal(ctcAnnual / 12), ...result };
  }

  // ── PF Settings ─────────────────────────────────────────────────────────────

  async getPfSettings(employeeId: string) {
    const s = await this.prisma.employeePfSettings.findUnique({ where: { employeeId } });
    if (s) return s;

    const emp = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        salaryStructure: {
          select: { pfEmployee: true, esiEmployee: true, template: { select: { pfEnabled: true, esiEnabled: true } } },
        },
      },
    });

    const hasPf = (emp?.salaryStructure?.pfEmployee ?? 0) > 0 || (emp?.salaryStructure?.template?.pfEnabled ?? false);
    const hasEsi = (emp?.salaryStructure?.esiEmployee ?? 0) > 0 || (emp?.salaryStructure?.template?.esiEnabled ?? false);

    return { employeeId, pfOptIn: hasPf, esiOptIn: hasEsi, vpfAmount: 0, pfAccountNumber: null, uanNumber: null, esiNumber: null };
  }

  async updatePfSettings(employeeId: string, orgId: string, dto: UpdatePfSettingsDto) {
    return this.prisma.employeePfSettings.upsert({
      where: { employeeId },
      update: dto,
      create: { employeeId, orgId, ...dto },
    });
  }

  async getBulkPfSettings(orgId: string) {
    const employees = await this.prisma.employee.findMany({
      where: { orgId, status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] } },
      select: {
        id: true, firstName: true, lastName: true, employeeCode: true,
        profilePhoto: true,
        department: { select: { name: true } },
        pfSettings: true,
        salaryStructure: {
          select: {
            grossSalary: true,
            pfEmployee: true,
            esiEmployee: true,
            template: { select: { pfEnabled: true, esiEnabled: true } },
          },
        },
      },
      orderBy: { firstName: 'asc' },
    });

    return employees.map(e => {
      const hasPfInStructure = (e.salaryStructure?.pfEmployee ?? 0) > 0 || (e.salaryStructure?.template?.pfEnabled ?? false);
      const hasEsiInStructure = (e.salaryStructure?.esiEmployee ?? 0) > 0 || (e.salaryStructure?.template?.esiEnabled ?? false);

      const pfOptIn = e.pfSettings ? e.pfSettings.pfOptIn : hasPfInStructure;
      const esiOptIn = e.pfSettings ? e.pfSettings.esiOptIn : hasEsiInStructure;

      return {
        ...e,
        grossSalary: e.salaryStructure?.grossSalary ?? 0,
        pfSettings: {
          pfOptIn,
          esiOptIn,
          vpfAmount: e.pfSettings?.vpfAmount ?? 0,
          pfAccountNumber: e.pfSettings?.pfAccountNumber ?? null,
          uanNumber: e.pfSettings?.uanNumber ?? null,
          esiNumber: e.pfSettings?.esiNumber ?? null,
        },
        pfMandatory: false,
      };
    });
  }

  // ── Salary Structure ─────────────────────────────────────────────────────────

  async removeSalaryStructure(employeeId: string, orgId: string) {
    const [existingV1, existingV2] = await Promise.all([
      this.prisma.salaryStructure.findUnique({ where: { employeeId } }),
      this.prisma.employeeSalaryAssignment.findUnique({ where: { employeeId } }),
    ]);
    if (!existingV1 && !existingV2) throw new NotFoundException('Salary structure not found');

    // Ensure they belong to same org
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (emp?.orgId !== orgId) throw new NotFoundException('Employee not found in this org');

    if (existingV1) {
      await this.prisma.salaryStructure.delete({ where: { employeeId } });
    }
    if (existingV2) {
      await this.prisma.employeeSalaryAssignment.delete({ where: { employeeId } });
    }
    return { success: true, message: 'Salary structure removed' };
  }

  async setSalaryStructure(employeeId: string, orgId: string, dto: CreateSalaryStructureDto, createdBy: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { designation: true }
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const pfSettings = await this.prisma.employeePfSettings.findUnique({ where: { employeeId } });
    let pfOptIn = pfSettings?.pfOptIn !== false;
    let esiOptIn = pfSettings?.esiOptIn !== false;
    if (dto.pfOptIn !== undefined) pfOptIn = dto.pfOptIn;
    if (dto.esiOptIn !== undefined) esiOptIn = dto.esiOptIn;

    if (dto.pfOptIn !== undefined || dto.esiOptIn !== undefined) {
      await this.prisma.employeePfSettings.upsert({
        where: { employeeId },
        update: { pfOptIn, esiOptIn },
        create: { employeeId, orgId, pfOptIn, esiOptIn },
      });
    }
    const vpf = pfSettings?.vpfAmount ?? 0;

    let calcResult: CalcResult | null = null;
    let basic = dto.basic, gross = 0;

    // If template + CTC provided, calculate everything
    if (dto.templateId && dto.ctcAnnual) {
      const template = await this.prisma.salaryTemplate.findFirst({
        where: { id: dto.templateId, orgId },
        include: {
          components: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
          versions: {
            orderBy: { versionNumber: 'desc' },
            take: 1,
            include: { items: { orderBy: { sortOrder: 'asc' } } },
          },
        },
      });

      if (!template) throw new NotFoundException('Template not found');

      const isPfReq = template.pfEnabled || template.versions?.[0]?.items?.some((i) => i.statutoryType === 'PF' || i.code?.toUpperCase().includes('PF'));
      const isEsiReq = template.esiEnabled || template.versions?.[0]?.items?.some((i) => i.statutoryType === 'ESI' || i.code?.toUpperCase().includes('ESI'));

      if (isPfReq && pfOptIn === false) {
        throw new BadRequestException(`Cannot assign template '${template.name}': This template requires PF contribution, but the employee has opted out of PF.`);
      }

      if (isEsiReq && esiOptIn === false) {
        throw new BadRequestException(`Cannot assign template '${template.name}': This template requires ESI contribution, but the employee is not opted-in for ESI.`);
      }

      if (template.versions?.length && template.versions[0].items?.length) {
        const vItems = template.versions[0].items;
        const calcItems = vItems.map((i) => ({
          componentId: i.componentMasterId || undefined,
          code: i.code,
          name: i.name,
          type: i.type,
          calcType: i.calcType,
          value: Number(i.value),
          basisComponentId: i.basisComponentId || undefined,
          formula: i.formula || undefined,
          taxable: i.taxable,
          includeInPFWage: i.includeInPFWage,
          includeInESIWage: i.includeInESIWage,
          statutoryType: i.statutoryType || undefined,
          sortOrder: i.sortOrder,
          showInPayslip: i.showInPayslip,
        }));

        const engineRes = this.salaryEngine.calculateSalary(
          dto.ctcAnnual,
          calcItems,
          {
            pfEnabled: template.pfEnabled,
            esiEnabled: template.esiEnabled,
            profTaxEnabled: template.profTaxEnabled,
          },
          1.0,
          vpf,
        );

        const basicItem = engineRes.items.find((i) => i.code.toLowerCase().includes('basic'))?.fullMonthlyAmount || 0;
        const hraItem = engineRes.items.find((i) => i.code.toLowerCase() === 'hra')?.fullMonthlyAmount || 0;
        const conveyanceItem = engineRes.items.find((i) => i.type === 'EARNING' && (i.code.toLowerCase().includes('conveyance') || i.code.toLowerCase() === 'ta' || i.code.toLowerCase() === 'ca'))?.fullMonthlyAmount || 0;
        const medicalItem = engineRes.items.find((i) => i.code.toLowerCase().includes('medical'))?.fullMonthlyAmount || 0;
        const specialItem = engineRes.items.find((i) => i.code.toLowerCase().includes('special'))?.fullMonthlyAmount || 0;

        basic = basicItem;
        gross = engineRes.grossEarnings;

        calcResult = {
          gross: engineRes.grossEarnings,
          basic: basicItem,
          hra: hraItem,
          conveyance: conveyanceItem,
          medicalAllow: medicalItem,
          specialAllow: specialItem,
          otherAllow: 0,
          pfEmployee: engineRes.employeePf,
          pfEmployer: engineRes.employerPf,
          esiEmployee: engineRes.employeeEsi,
          esiEmployer: engineRes.employerEsi,
          profTax: engineRes.profTax,
          tds: dto.tds || 0,
          netSalary: engineRes.netPay,
          earnings: {
            basic: basicItem,
            hra: hraItem,
            ta: conveyanceItem,
            medical: medicalItem,
            special: specialItem,
          },
          deductions: {
            pfEmployee: engineRes.employeePf,
            esiEmployee: engineRes.employeeEsi,
            profTax: engineRes.profTax,
            tds: dto.tds || 0,
          },
        } as any;
      } else {
        calcResult = calculateSalary(dto.ctcAnnual, template.components as any, template, pfOptIn, vpf);
        basic = calcResult.earnings['basic'] ?? dto.basic;
        gross = calcResult.gross;
      }
    } else {
      // Manual entry
      gross = [dto.basic, dto.hra, dto.conveyance, dto.medicalAllow, dto.specialAllow, dto.otherAllow]
        .reduce((s, v) => s + (v || 0), 0);
    }

    const annualSalary = dto.templateId && dto.ctcAnnual ? dto.ctcAnnual : gross * 12;

    if (employee.designation) {
      const minCtc = Number(employee.designation.minCtc || 0);
      const maxCtc = Number(employee.designation.maxCtc || 0);

      if (minCtc > 0 && annualSalary < minCtc) {
        throw new BadRequestException(`Salary (₹${annualSalary.toLocaleString('en-IN')}) cannot be less than the minimum CTC (₹${minCtc.toLocaleString('en-IN')}) defined for designation: ${employee.designation.name}`);
      }
      if (maxCtc > 0 && annualSalary > maxCtc) {
        throw new BadRequestException(`Salary (₹${annualSalary.toLocaleString('en-IN')}) cannot exceed the maximum CTC (₹${maxCtc.toLocaleString('en-IN')}) defined for designation: ${employee.designation.name}`);
      }
    }

    const pfEmployee = calcResult?.pfEmployee ?? (pfOptIn ? basic * 0.12 : 0);
    const pfEmployer = calcResult?.pfEmployer ?? pfEmployee;
    const esiEmployee = calcResult?.esiEmployee ?? (gross <= 21000 ? gross * 0.0075 : 0);
    const esiEmployer = calcResult?.esiEmployer ?? (gross <= 21000 ? gross * 0.0325 : 0);

    const data: any = {
      templateId: dto.templateId,
      ctcAnnual: dto.ctcAnnual ?? 0,
      effectiveFrom: new Date(dto.effectiveFrom),
      basic: calcResult?.earnings['basic'] ?? dto.basic,
      hra: calcResult?.earnings['hra'] ?? (dto.hra || 0),
      conveyance: calcResult?.earnings['ta'] ?? calcResult?.earnings['conveyance'] ?? (dto.conveyance || 0),
      medicalAllow: calcResult?.earnings['medical'] ?? (dto.medicalAllow || 0),
      specialAllow: calcResult?.earnings['special'] ?? calcResult?.earnings['remainder'] ?? (dto.specialAllow || 0),
      otherAllow: dto.otherAllow || 0,
      grossSalary: gross || calcResult?.gross || 0,
      pfEmployee, pfEmployer, esiEmployee, esiEmployer,
      profTax: calcResult?.profTax ?? (dto.profTax || 0),
      tds: dto.tds || 0,
      componentSnapshot: calcResult ? JSON.parse(JSON.stringify(calcResult)) : null,
    };

    const existing = await this.prisma.salaryStructure.findUnique({ where: { employeeId } });
    if (existing) {
      if (!dto.revisionReason?.trim()) {
        throw new BadRequestException('Revision Reason is mandatory when updating an existing salary structure');
      }

      await this.prisma.salaryRevision.create({
        data: {
          structureId: existing.id, employeeId, orgId,
          reason: dto.revisionReason,
          oldGross: existing.grossSalary, newGross: data.grossSalary,
          effectiveFrom: data.effectiveFrom, createdBy,
          oldSnapshot: JSON.parse(JSON.stringify({
            basic: existing.basic, hra: existing.hra, conveyance: existing.conveyance,
            medicalAllow: existing.medicalAllow, specialAllow: existing.specialAllow,
            otherAllow: existing.otherAllow, grossSalary: existing.grossSalary,
            pfEmployee: existing.pfEmployee, esiEmployee: existing.esiEmployee,
            profTax: existing.profTax, tds: existing.tds, ctcAnnual: existing.ctcAnnual,
            componentSnapshot: existing.componentSnapshot,
          })),
          newSnapshot: JSON.parse(JSON.stringify(data)),
        },
      });
      return this.prisma.salaryStructure.update({ where: { employeeId }, data });
    }
    return this.prisma.salaryStructure.create({ data: { employeeId, orgId, ...data } });
  }

  async getSalaryStructure(employeeId: string) {
    return this.prisma.salaryStructure.findUnique({
      where: { employeeId },
      include: {
        revisions: { orderBy: { createdAt: 'desc' }, take: 10 },
        template: { include: { components: { orderBy: { sortOrder: 'asc' } } } },
        employee: { select: { firstName: true, lastName: true, employeeCode: true } },
      },
    });
  }

  // ── Late Deduction Policy ──────────────────────────────────────────────────

  async getLateDeductionPolicy(orgId: string) {
    try {
      const policy = await this.prisma.lateDeductionPolicy.findUnique({ where: { orgId } });
      return policy ?? {
        orgId, enabled: false,
        graceLateCount: 3, deductionMethod: 'PERCENT_BASIC',
        ratePercent: 1, fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0,
      };
    } catch {
      return { orgId, enabled: false, graceLateCount: 3, deductionMethod: 'PERCENT_BASIC', ratePercent: 1, fixedAmount: 0, halfDayAfterN: 2, maxDeductionPercent: 0 };
    }
  }

  async upsertLateDeductionPolicy(orgId: string, dto: UpdateLateDeductionPolicyDto) {
    try {
      return await this.prisma.lateDeductionPolicy.upsert({
        where: { orgId },
        update: dto,
        create: { orgId, ...dto },
      });
    } catch {
      throw new Error('Migration not applied yet. Run: npx prisma migrate deploy');
    }
  }

  /** Calculate late deduction amount for one employee in a month */
  calcLateDeduction(lateCount: number, basicSalary: number, policy: any, workingDays?: number): number {
    if (!policy?.enabled || lateCount <= 0) return 0;
    const deductible = Math.max(0, lateCount - (policy.graceLateCount ?? 3));
    if (deductible === 0) return 0;

    let amount = 0;
    if (policy.deductionMethod === 'PERCENT_BASIC') {
      amount = basicSalary * deductible * (policy.ratePercent ?? 1) / 100;
    } else if (policy.deductionMethod === 'PER_LATE_FIXED') {
      amount = deductible * (policy.fixedAmount ?? 0);
    } else if (policy.deductionMethod === 'HALF_DAY_AFTER') {
      // Every N lates beyond grace = 0.5 LOP day
      const halfDays = Math.floor(deductible / (policy.halfDayAfterN ?? 2)) * 0.5;
      // Convert half days to ₹ using per-day rate based on working days (default 26)
      const divisor = (workingDays && workingDays > 0) ? workingDays : 26;
      amount = halfDays * (basicSalary / divisor);
    }

    // Apply cap
    if (policy.maxDeductionPercent > 0) {
      const cap = basicSalary * policy.maxDeductionPercent / 100;
      amount = Math.min(amount, cap);
    }
    return amount;
  }

  // ── Min Hours Policy ──────────────────────────────────────────────────────

  async getMinHoursPolicy(orgId: string) {
    try {
      const policy = await this.prisma.minHoursPolicy.findUnique({ where: { orgId } });
      return policy ?? { orgId, enabled: false, graceHours: 5, useShiftMinHours: true, fixedMonthlyHours: 0 };
    } catch {
      // Table not yet migrated — return safe defaults
      return { orgId, enabled: false, graceHours: 5, useShiftMinHours: true, fixedMonthlyHours: 0 };
    }
  }

  async upsertMinHoursPolicy(orgId: string, dto: UpdateMinHoursPolicyDto) {
    try {
      return await this.prisma.minHoursPolicy.upsert({
        where: { orgId },
        update: dto,
        create: { orgId, ...dto },
      });
    } catch {
      throw new Error('Migration not applied yet. Run: npx prisma migrate deploy');
    }
  }

  // ── Strict Attendance Policy ────────────────────────────────────────────────

  async getStrictAttendancePolicy(orgId: string) {
    try {
      const policy = await this.prisma.strictAttendancePolicy.findUnique({ where: { orgId } });
      return policy ?? { orgId, enabled: false, absentThreshold: 3.5, halfDayThreshold: 7.0 };
    } catch {
      return { orgId, enabled: false, absentThreshold: 3.5, halfDayThreshold: 7.0 };
    }
  }

  async upsertStrictAttendancePolicy(orgId: string, dto: UpdateStrictAttendancePolicyDto) {
    return this.prisma.strictAttendancePolicy.upsert({
      where: { orgId },
      create: { orgId, ...dto },
      update: { ...dto },
    });
  }

  async getUnapprovedLeavePolicy(orgId: string) {
    let policy = await this.prisma.unapprovedLeavePolicy.findUnique({ where: { orgId } });
    if (!policy) {
      policy = await this.prisma.unapprovedLeavePolicy.create({ data: { orgId } });
    }
    return policy;
  }

  async upsertUnapprovedLeavePolicy(orgId: string, dto: UpdateUnapprovedLeavePolicyDto) {
    return this.prisma.unapprovedLeavePolicy.upsert({
      where: { orgId },
      create: { orgId, ...dto },
      update: { ...dto },
    });
  }

  /**
   * Calculate min hours deduction.
   * deductionAmount = shortfallHours × hourlyRate
   * hourlyRate = basic / (workingDays × shiftMinHours)
   */
  calcMinHoursDeduction(
    totalMinutesWorked: number,
    requiredMinutes: number,
    graceMinutes: number,
    baseSalary: number,
    workingDays: number,
    shiftMinHours: number,
  ): { deduction: number; shortfallHours: number; requiredHours: number; workedHours: number } {
    const workedHours = totalMinutesWorked / 60;
    const requiredHours = requiredMinutes / 60;
    const graceHours = graceMinutes / 60;
    const threshold = requiredHours - graceHours;
    const shortfallHours = workedHours >= threshold ? 0 : threshold - workedHours;
    if (shortfallHours <= 0) return { deduction: 0, shortfallHours: 0, requiredHours, workedHours };
    // Hourly rate = basic / (workingDays × shift min hours)
    const hourlyRate = workingDays > 0 && shiftMinHours > 0
      ? baseSalary / (workingDays * shiftMinHours)
      : 0;
    const deduction = shortfallHours * hourlyRate;
    return { deduction, shortfallHours, requiredHours, workedHours };
  }

  async getSalaryRevisions(employeeId: string) {
    const structure = await this.prisma.salaryStructure.findUnique({ where: { employeeId } });
    if (!structure) return [];
    return this.prisma.salaryRevision.findMany({
      where: { structureId: structure.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrgSalaryList(orgId: string, page = 1, limit = 1000) {
    const skip = (page - 1) * limit;

    const [v2Assignments, v1Structures] = await Promise.all([
      this.prisma.employeeSalaryAssignment.findMany({
        where: { employee: { orgId } },
        include: {
          template: { select: { id: true, name: true, templateType: true } },
          currentRevision: {
            include: {
              items: { orderBy: { sortOrder: 'asc' } },
            },
          },
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true, status: true,
              profilePhoto: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
              pfSettings: true,
            },
          },
        },
      }),
      this.prisma.salaryStructure.findMany({
        where: { orgId },
        include: {
          template: { select: { name: true, templateType: true } },
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true, status: true,
              profilePhoto: true,
              department: { select: { name: true } },
              designation: { select: { name: true } },
              pfSettings: true,
            },
          },
        },
      }),
    ]);

    const v2EmployeeIds = new Set(v2Assignments.filter(a => a.currentRevision).map(a => a.employeeId));

    const formattedV2 = v2Assignments
      .filter(a => a.currentRevision)
      .map(a => {
        const rev = a.currentRevision!;
        const items = rev.items || [];
        const earnings = items.filter(i => (i.type as string).toUpperCase() === 'EARNING');
        const grossSalary = earnings.reduce((sum, i) => sum + Number(i.monthlyAmount || 0), 0);

        const basicItem = earnings.find(i => i.code?.toLowerCase().includes('basic') || i.name?.toLowerCase().includes('basic'));
        const basic = basicItem ? Number(basicItem.monthlyAmount) : 0;

        const hraItem = earnings.find(i => i.code?.toLowerCase() === 'hra' || i.name?.toLowerCase().includes('house rent'));
        const hra = hraItem ? Number(hraItem.monthlyAmount) : 0;

        const convItem = earnings.find(i => i.code?.toLowerCase().includes('conveyance') || i.code?.toLowerCase() === 'ca');
        const conveyance = convItem ? Number(convItem.monthlyAmount) : 0;

        const medItem = earnings.find(i => i.code?.toLowerCase().includes('medical') || i.code?.toLowerCase() === 'ma');
        const medicalAllow = medItem ? Number(medItem.monthlyAmount) : 0;

        const specialItem = earnings.find(i => i.code?.toLowerCase().includes('special') || i.code?.toLowerCase() === 'sa');
        const specialAllow = specialItem ? Number(specialItem.monthlyAmount) : 0;

        const otherItem = earnings.find(i => i.code?.toLowerCase().includes('other'));
        const otherAllow = otherItem ? Number(otherItem.monthlyAmount) : 0;

        const pfItem = items.find(i =>
          ((i.type as string).toUpperCase() === 'EMPLOYEE_DEDUCTION' || (i.type as string).toUpperCase() === 'STATUTORY' || (i.type as string).toUpperCase() === 'DEDUCTION') &&
          (i.code?.toLowerCase().includes('pf') || i.name?.toLowerCase().includes('pf')) &&
          !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer')
        );
        const pfEmployee = pfItem ? Number(pfItem.monthlyAmount) : 0;

        const esiItem = items.find(i =>
          ((i.type as string).toUpperCase() === 'EMPLOYEE_DEDUCTION' || (i.type as string).toUpperCase() === 'STATUTORY' || (i.type as string).toUpperCase() === 'DEDUCTION') &&
          (i.code?.toLowerCase().includes('esi') || i.name?.toLowerCase().includes('esi')) &&
          !i.code?.toLowerCase().includes('employer') && !i.name?.toLowerCase().includes('employer')
        );
        const esiEmployee = esiItem ? Number(esiItem.monthlyAmount) : 0;

        const ptItem = items.find(i =>
          (i.code?.toLowerCase().includes('prof') || i.code?.toLowerCase().includes('pt') || i.name?.toLowerCase().includes('professional'))
        );
        const profTax = ptItem ? Number(ptItem.monthlyAmount) : 0;

        const tdsItem = items.find(i =>
          (i.code?.toLowerCase().includes('tds') || i.name?.toLowerCase().includes('tax deducted'))
        );
        const tds = tdsItem ? Number(tdsItem.monthlyAmount) : 0;

        return {
          id: a.id,
          employeeId: a.employeeId,
          templateId: a.templateId,
          basic,
          hra,
          conveyance,
          medicalAllow,
          specialAllow,
          otherAllow,
          grossSalary,
          pfEmployee,
          esiEmployee,
          profTax,
          tds,
          ctcAnnual: Number(rev.annualCtc || 0),
          effectiveFrom: rev.effectiveFrom || a.effectiveFrom,
          template: a.template ? { name: a.template.name } : null,
          employee: a.employee,
          isV2: true,
        };
      });

    // Only include V1 records for employees who don't have a V2 assignment yet
    const remainingV1 = v1Structures.filter(s => !v2EmployeeIds.has(s.employeeId));

    const combined = [...formattedV2, ...remainingV1].sort((a, b) =>
      (a.employee?.firstName || '').localeCompare(b.employee?.firstName || '')
    );

    const paginated = combined.slice(skip, skip + limit);
    return {
      data: paginated,
      meta: {
        total: combined.length,
        page,
        limit,
        totalPages: Math.ceil(combined.length / limit) || 1,
      },
    };
  }

  // ── Payroll Run ──────────────────────────────────────────────────────────────

  async preCheckPayroll(orgId: string, dto: RunPayrollDto) {
    const { month, year, employeeIds } = dto;
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 0);
    to.setHours(23, 59, 59, 999);

    const whereIds = employeeIds?.length ? { in: employeeIds } : undefined;

    // 1. Attendance Check (Pending Regularizations & Anomalies)
    const pendingRegularizations = await this.prisma.regularizationRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', attendance: { date: { gte: from, lte: to } } }
    });

    const attendances = await this.prisma.attendance.findMany({
      where: { orgId, employeeId: whereIds, date: { gte: from, lte: to } },
      select: { employeeId: true, date: true, lateMark: true, status: true }
    });

    const approvedLeaves = await this.prisma.leaveRequest.findMany({
      where: { orgId, employeeId: whereIds, status: 'APPROVED', fromDate: { lte: to }, toDate: { gte: from } }
    });

    let lateCount = 0;
    let presentOnLeaveCount = 0;

    attendances.forEach(a => {
      if (a.lateMark) lateCount++;
      if (a.status === 'PRESENT' || a.status === 'HALF_DAY') {
        const hasLeave = approvedLeaves.some(l => 
          l.employeeId === a.employeeId && 
          a.date.getTime() >= l.fromDate.getTime() && 
          a.date.getTime() <= l.toDate.getTime()
        );
        if (hasLeave) presentOnLeaveCount++;
      }
    });

    const totalAttendanceAnomalies = pendingRegularizations + presentOnLeaveCount;

    // 2. Leaves Check
    const pendingLeaves = await this.prisma.leaveRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', fromDate: { lte: to }, toDate: { gte: from } }
    });

    // 3. Expense Check
    const pendingExpenses = await this.prisma.expenseRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', date: { gte: from, lte: to } }
    });

    // 4. Overtime Check
    const pendingOvertime = await this.prisma.overtimeRequest.count({
      where: { orgId, employeeId: whereIds, status: 'PENDING', date: { gte: from, lte: to } }
    });

    let attendanceMessage = 'Attendance synced';
    if (totalAttendanceAnomalies > 0) {
       const parts = [];
       if (pendingRegularizations > 0) parts.push(`${pendingRegularizations} pending regularizations`);
       if (presentOnLeaveCount > 0) parts.push(`${presentOnLeaveCount} present-on-leave`);
       attendanceMessage = `${parts.join(', ')} conflicts`;
    } else if (lateCount > 0) {
       attendanceMessage = `${lateCount} late marks found (Warning)`;
    }

    return {
      attendance: {
        pending: totalAttendanceAnomalies,
        status: totalAttendanceAnomalies > 0 ? 'ERROR' : lateCount > 0 ? 'WARNING' : 'SUCCESS',
        message: attendanceMessage
      },
      leaves: {
        pending: pendingLeaves,
        status: pendingLeaves > 0 ? 'ERROR' : 'SUCCESS',
        message: pendingLeaves > 0 ? `${pendingLeaves} pending leave requests` : 'Leaves approved'
      },
      expenses: {
        pending: pendingExpenses,
        status: pendingExpenses > 0 ? 'ERROR' : 'SUCCESS', // User requested blocking behavior
        message: pendingExpenses > 0 ? `${pendingExpenses} pending expense claims` : 'Expenses verified'
      },
      overtime: {
        pending: pendingOvertime,
        status: pendingOvertime > 0 ? 'WARNING' : 'SUCCESS', // Warning allows bypass
        message: pendingOvertime > 0 ? `${pendingOvertime} pending overtime requests` : 'Overtime verified'
      }
    };
  }

  async runPayroll(orgId: string, dto: RunPayrollDto, runBy: string) {
    const { month, year } = dto;
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 0);
    to.setHours(23, 59, 59, 999);

    const where: any = { orgId, status: 'ACTIVE' };
    if (dto.employeeIds?.length) where.id = { in: dto.employeeIds };

    const employees = await this.prisma.employee.findMany({
      where,
      include: {
        salaryStructure: {
          include: { template: { include: { components: { orderBy: { sortOrder: 'asc' } } } } },
        },
        salaryAssignment: {
          include: {
            currentRevision: {
              include: { items: { orderBy: { sortOrder: 'asc' } } },
            },
            template: true,
          },
        },
        pfSettings: true,
        shiftAssignments: {
          where: { effectiveFrom: { lte: to } },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
          include: { shift: true },
        },
      },
    });

    // Org-level holidays (non-restricted = public holidays, no work)
    const holidays = await this.prisma.holiday.findMany({
      where: { orgId, date: { gte: from, lte: to }, restricted: false },
      select: { date: true },
    });
    const holidaySet = new Set(holidays.map(h => h.date.toISOString().split('T')[0]));

    // Fetch policies once for the org (safe — returns null if table not yet migrated)
    const [latePolicy, minHoursPolicy, leavePolicies, unapprovedLeavePolicy, workPolicy, specialDays] = await Promise.all([
      this.prisma.lateDeductionPolicy.findUnique({ where: { orgId } }).catch(() => null),
      this.prisma.minHoursPolicy.findUnique({ where: { orgId } }).catch(() => null),
      this.prisma.leavePolicy.findMany({ where: { orgId } }).catch(() => []),
      this.prisma.unapprovedLeavePolicy.findUnique({ where: { orgId } }).catch(() => null),
      this.prisma.workPolicy.findUnique({ where: { orgId } }).catch(() => null),
      this.prisma.specialWorkingDay.findMany({ where: { orgId, date: { gte: from, lte: to } }, select: { date: true } }).catch(() => []),
    ]);
    const specialSet = new Set(specialDays.map(s => s.date.toISOString().split('T')[0]));
    const paidLeaveTypes = new Set(leavePolicies.filter(p => p.isPaid).map(p => p.leaveType));
    paidLeaveTypes.add('COMP_OFF');
    paidLeaveTypes.add('Compensatory Leave');

    const overtimeSet = new Set(dto.overtimeEmployeeIds || []);
    const exemptLateSet = new Set(dto.exemptLateArrivalIds || []);
    const exemptMinHoursSet = new Set(dto.exemptMinHoursIds || []);

    const processed: any[] = [];
    const skipped: any[] = [];

    let estimateTotalBasic = 0;
    let estimateTotalAllowances = 0;
    let estimateTotalOtherEarnings = 0;
    let estimateTotalDeductions = 0;


    for (const emp of employees) {
      const s = emp.salaryStructure;
      const revision = (emp as any).salaryAssignment?.currentRevision;
      if (!s && !revision) {
        skipped.push({ id: emp.id, name: `${emp.firstName} ${emp.lastName}`, reason: 'No salary structure or assignment' });
        continue;
      }

      const existing = await this.prisma.payrollRecord.findUnique({
        where: { employeeId_year_month: { employeeId: emp.id, year, month } },
      });
      if (existing?.status === 'PAID') {
        skipped.push({ id: emp.id, name: `${emp.firstName} ${emp.lastName}`, reason: 'Already paid' });
        continue;
      }

      // ── Employee's shift (for working days calc + min hours) ─────────────────
      const employeeShift = emp.shiftAssignments?.[0]?.shift;
      const shiftMinHours = employeeShift?.minHours ?? 8;
      const isNightShift = employeeShift?.isNight ?? false;
      // Some shifts include Saturday — check if breakMinutes config implies 6-day
      // For now: Mon-Fri standard; if shift has isNight, no change to working days
      // (Sat working day support can be added as a shift property later)

      // ── Working days (Mon-Fri, excluding public holidays) ───────────────────
      let workingDays = 0; // Total working days in the full month
      let activeWorkingDays = 0; // Working days during employee's active tenure
      let coreActiveWorkingDays = 0; // Always excludes weekends/holidays for LOP calc

      const curFull = new Date(from);
      curFull.setHours(0, 0, 0, 0);
      const toEnd = new Date(to);
      toEnd.setHours(23, 59, 59, 999);
      while (curFull <= toEnd) {
        const isWorkDay = this.checkIsWorkDay(curFull, workPolicy, holidaySet, specialSet);
        if (dto.payrollMode === 'CALENDAR_DAYS' || isWorkDay) workingDays++;
        curFull.setDate(curFull.getDate() + 1);
      }

      let startDt = new Date(from);
      if (emp.joiningDate && new Date(emp.joiningDate) > startDt) {
        startDt = new Date(emp.joiningDate);
      }
      startDt.setHours(0, 0, 0, 0);

      let endDt = new Date(to);
      if (emp.exitDate && new Date(emp.exitDate) < endDt) {
        endDt = new Date(emp.exitDate);
      }
      endDt.setHours(23, 59, 59, 999);

      if (startDt <= endDt) {
        const cur = new Date(startDt);
        while (cur <= endDt) {
          const isWorkDay = this.checkIsWorkDay(cur, workPolicy, holidaySet, specialSet);
          if (dto.payrollMode === 'CALENDAR_DAYS' || isWorkDay) activeWorkingDays++;
          if (isWorkDay) coreActiveWorkingDays++;
          cur.setDate(cur.getDate() + 1);
        }
      }

      // ── Attendance & LOP calculation ─────────────────────────────────────────
      let presentDays = 0;
      let actualPresent = 0;
      let lopDays = 0;
      let lateCount = 0;
      let unpaidApprovedLeaveDays = 0;
      let totalMinutesWorked = 0;

      // Sum total minutes worked this month
      const attSummary = dto.attendanceSource === 'TRACKER'
        ? await this.prisma.trackerAttendance.aggregate({
          where: { employeeId: emp.id, date: { gte: from, lte: to } },
          _sum: { totalMinutes: true },
        })
        : await this.prisma.attendance.aggregate({
          where: { employeeId: emp.id, date: { gte: from, lte: to } },
          _sum: { totalMinutes: true },
        });
      totalMinutesWorked = attSummary._sum.totalMinutes ?? 0;

      if (dto.payrollMode === 'FULL_MONTH') {
        presentDays = activeWorkingDays;
        actualPresent = activeWorkingDays;
        // Still count late marks for record-keeping, but no deduction in FULL_MONTH
        lateCount = await this.prisma.attendance.count({
          where: { employeeId: emp.id, date: { gte: from, lte: to }, lateMark: true },
        });

      } else {
        // Count late marks (only meaningful for LOP_BASED and ACTUAL_DAYS)
        lateCount = await this.prisma.attendance.count({
          where: { employeeId: emp.id, date: { gte: from, lte: to }, lateMark: true },
        });

        if (dto.payrollMode === 'ACTUAL_DAYS') {
          // In ACTUAL_DAYS, presentDays = exact distinct days with any attendance
          // Ignore leaves, LOP logic doesn't strictly apply, we just pay for days present.
          const distinctDays = await this.prisma.attendance.groupBy({
            by: ['date'],
            where: { employeeId: emp.id, orgId, date: { gte: from, lte: to }, status: { in: ['PRESENT', 'HALF_DAY'] } },
          });
          
          const validWorkingDays = distinctDays.filter(d => {
            const dateObj = new Date(d.date);
            return this.checkIsWorkDay(dateObj, workPolicy, holidaySet, specialSet);
          });
          
          presentDays = validWorkingDays.length;
          actualPresent = presentDays;
          lopDays = Math.max(0, activeWorkingDays - presentDays);
        } else {
          // LOP_BASED: default
          let leaveDaysInMonth = 0;
          const fullLeaveDates = new Set<string>();

          // Fetch all leave policies to know which are paid/unpaid
          const leavePolicies = await this.prisma.leavePolicy.findMany({ where: { orgId } });
          const paidLeaveTypes = new Set(leavePolicies.filter(p => p.isPaid).map(p => p.leaveType));

          // Calculate approved leaves
          const approvedLeaves = await this.prisma.leaveRequest.findMany({
            where: { employeeId: emp.id, status: 'APPROVED', fromDate: { lte: to }, toDate: { gte: from } },
          });
          
          for (const l of approvedLeaves) {
            const isPaid = paidLeaveTypes.has(l.leaveType);

            // Count leaves within the active working days timeframe
            const lStart = new Date(Math.max(from.getTime(), new Date(l.fromDate).getTime(), startDt.getTime()));
            const lEnd = new Date(Math.min(to.getTime(), new Date(l.toDate).getTime(), endDt.getTime()));

            if (lStart <= lEnd) {
              const d = new Date(lStart);
              while (d <= lEnd) {
                const ds = d.toISOString().split('T')[0];
                if (isPaid) {
                  fullLeaveDates.add(ds);
                }
                if (this.checkIsWorkDay(d, workPolicy, holidaySet, specialSet)) {
                  const dayVal = l.isHalfDay ? 0.5 : 1;
                  if (isPaid) {
                    leaveDaysInMonth += dayVal;
                  } else {
                    unpaidApprovedLeaveDays += dayVal;
                  }
                }
                d.setDate(d.getDate() + 1);
              }
            }
          }

          const hasAttendance = await this.prisma.attendance.count({
            where: { employeeId: emp.id, orgId },
          });

          if (hasAttendance === 0) {
            presentDays = Math.min(coreActiveWorkingDays, leaveDaysInMonth);
            actualPresent = 0;
            lopDays = Math.max(0, coreActiveWorkingDays - presentDays);
          } else {
            const attRecords = await this.prisma.attendance.findMany({
              where: { employeeId: emp.id, date: { gte: from, lte: to }, status: { in: ['PRESENT', 'HALF_DAY'] } },
              select: { halfDay: true, date: true },
            });
            actualPresent = attRecords.reduce((s, a) => {
              const dateStr = a.date.toISOString().split('T')[0];
              const isWorkingDay = this.checkIsWorkDay(a.date, workPolicy, holidaySet, specialSet);
              
              // Ignore attendance on non-working days so they don't offset weekday LOP
              if (!isWorkingDay) return s;

              // Ignore attendance on full leave days to prevent offsetting LOP days
              if (fullLeaveDates.has(dateStr)) return s;
              
              return s + (a.halfDay ? 0.5 : 1);
            }, 0);
            presentDays = Math.min(coreActiveWorkingDays, actualPresent + leaveDaysInMonth);
            lopDays = Math.max(0, coreActiveWorkingDays - actualPresent - leaveDaysInMonth);
          }
        }
      }

      let unapprovedLeaveDaysForPenalty = 0;
      if (unapprovedLeavePolicy?.enabled && dto.payrollMode !== 'FULL_MONTH') {
        unapprovedLeaveDaysForPenalty = Math.max(0, lopDays - unpaidApprovedLeaveDays);
      }
      
      // USER REQUEST: All absent days (LOP) should NOT reduce Earnings, but rather show as a direct deduction line item.
      // So lopRatio is ONLY used to pro-rate based on active tenure (mid-month joiners).
      const lopRatio = workingDays > 0 ? activeWorkingDays / workingDays : 1;

      // ── Salary calculation ────────────────────────────────────────────────────
      const pfOptIn = emp.pfSettings?.pfOptIn !== false;
      const vpf = emp.pfSettings?.vpfAmount ?? 0;
      const ctcToUse = s?.ctcAnnual && s.ctcAnnual > 0 ? s.ctcAnnual : (s?.grossSalary ? s.grossSalary * 12 : Number(revision?.annualCtc || 0));

      let result: import('./salary-calculator').CalcResult;

      let overriddenLateDed: number | null = null;
      let overriddenMinHoursDed: number | null = null;
      let overriddenUnapprovedLeaveDed: number | null = null;

      if (dto.customComponents?.length && (!dto.employeeIds?.length || dto.employeeIds.includes(emp.id))) {
        dto.customComponents.forEach(cc => {
          if (cc.code === 'late_deduction') overriddenLateDed = cc.isDeleted ? 0 : cc.amount;
          else if (cc.code === 'min_hours_deduction') overriddenMinHoursDed = cc.isDeleted ? 0 : cc.amount;
          else if (cc.code === 'unapproved_leave_deduction') overriddenUnapprovedLeaveDed = cc.isDeleted ? 0 : cc.amount;
        });
      }

      if (revision) {
        const engineItems = revision.items.map((i) => ({
          componentId: i.componentMasterId || undefined,
          code: i.code,
          name: i.name,
          type: i.type,
          calcType: 'FIXED',
          value: Number(i.monthlyAmount),
          taxable: i.taxable,
          includeInPFWage: i.includeInPFWage,
          includeInESIWage: i.includeInESIWage,
          sortOrder: i.sortOrder,
          showInPayslip: i.showInPayslip,
        }));

        const breakdown = this.salaryEngine.calculateSalary(
          Number(revision.annualCtc),
          engineItems,
          {},
          lopRatio,
          Number(revision.vpfAmount) || vpf,
        );

        const components = breakdown.items.map((item) => ({
          code: item.code,
          name: item.name,
          type: item.type === 'EARNING' ? 'EARNING' : 'DEDUCTION',
          amount: item.earnedAmount,
          showInPayslip: item.showInPayslip,
        }));

        const earningsDict: Record<string, number> = {};
        const deductionsDict: Record<string, number> = {};

        breakdown.items.forEach((item) => {
          if (item.type === 'EARNING') earningsDict[item.code] = item.earnedAmount;
          else deductionsDict[item.code] = item.earnedAmount;
        });

        result = {
          components,
          earnings: earningsDict,
          deductions: deductionsDict,
          gross: breakdown.grossEarnings,
          contractualGross: breakdown.contractualGross,
          totalDeductions: breakdown.totalDeductions,
          inHandSalary: breakdown.netPay,
          pfEmployee: breakdown.employeePf,
          pfEmployer: breakdown.employerPf,
          pfAdminCharge: breakdown.pfAdminCharge,
          esiEmployee: breakdown.employeeEsi,
          esiEmployer: breakdown.employerEsi,
          profTax: breakdown.profTax,
          miscCtc: breakdown.miscCtc,
          finalCtc: breakdown.annualCtc,
        };
      } else if (s && s.template && ctcToUse > 0) {
        const mergedComponents = [...(s.template.components as any[])];
        if (dto.customComponents?.length && (!dto.employeeIds?.length || dto.employeeIds.includes(emp.id))) {
          dto.customComponents.forEach(cc => {
            const idx = mergedComponents.findIndex(c => c.code === cc.code);
            if (idx !== -1) {
              if (cc.isDeleted) {
                mergedComponents[idx] = { ...mergedComponents[idx], isDeleted: true };
              } else {
                mergedComponents[idx] = { ...mergedComponents[idx], calcType: 'custom_fixed', calcValue: cc.amount, isCustom: true };
              }
            } else if (!cc.isDeleted) {
              mergedComponents.push({
                code: cc.code, name: cc.name, componentType: cc.type, calcType: 'custom_fixed', calcValue: cc.amount, sortOrder: 99, isActive: true, showInPayslip: true, isCustom: true
              });
            }
          });
        }
        result = calculateSalary(
          ctcToUse, mergedComponents, s.template,
          pfOptIn, vpf, lopRatio,
          s.grossSalary, // BUG 6 FIX: pass contractual gross for ESI threshold
        );
        // FIX: Inject TDS override into the result for template users
        if (s.tds > 0) {
          result.deductions['tds'] = s.tds;
          result.totalDeductions = result.totalDeductions + s.tds;
          result.inHandSalary = result.inHandSalary - s.tds;
          result.components.push({ code: 'tds', name: 'TDS (monthly override)', type: 'DEDUCTION', amount: s.tds, showInPayslip: true });
        }
      } else {
        // Manual salary structure
        let fullBasic = s.basic;
        let fullHra = s.hra;
        let fullConveyance = s.conveyance;
        let fullMedical = s.medicalAllow;
        let fullSpecial = s.specialAllow;
        let fullOther = s.otherAllow;

        let basic = fullBasic * lopRatio;
        let hra = fullHra * lopRatio;
        let conveyance = fullConveyance * lopRatio;
        let medicalAllow = fullMedical * lopRatio;
        let specialAllow = fullSpecial * lopRatio;
        let otherAllow = fullOther * lopRatio;

        let customEarningTotal = 0;
        let customDeductionTotal = 0;
        const customComps: any[] = [];

        if (dto.customComponents?.length && (!dto.employeeIds?.length || dto.employeeIds.includes(emp.id))) {
          dto.customComponents.forEach(cc => {
            if (cc.code === 'basic') basic = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code === 'hra') hra = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code === 'conveyance') conveyance = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code === 'medicalAllow') medicalAllow = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code === 'specialAllow') specialAllow = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code === 'otherAllow') otherAllow = cc.isDeleted ? 0 : cc.amount;
            else if (cc.code !== 'late_deduction' && cc.code !== 'min_hours_deduction' && cc.code !== 'unapproved_leave_deduction') {
              if (!cc.isDeleted) {
                if (cc.type === 'EARNING') customEarningTotal += cc.amount;
                if (cc.type === 'DEDUCTION') customDeductionTotal += cc.amount;
                customComps.push({ code: cc.code, name: cc.name, type: cc.type, amount: cc.amount, showInPayslip: true, isCustom: true });
              }
            }
          });
        }

        const fullGross = fullBasic + fullHra + fullConveyance + fullMedical + fullSpecial + fullOther + customEarningTotal;
        const gross = basic + hra + conveyance + medicalAllow + specialAllow + otherAllow + customEarningTotal;
        const lopDeductionAmount = fullGross - gross;

        // BUG 6 FIX: ESI on contractual gross
        
        let pfWage = basic + conveyance;
        if (pfWage > 15000) pfWage = 15000;
        const pfEmp = pfOptIn ? pfWage * 0.12 + vpf : 0;
        
        const esiActive = s.grossSalary <= 21000; // contractual check
        const esicWage = basic + hra + conveyance;
        const esiEmp = esiActive ? esicWage * 0.0075 : 0;
        const profTax = calcProfTax(gross);
        const totalDed = pfEmp + esiEmp + profTax + s.tds + customDeductionTotal + lopDeductionAmount;

        // Build mock components array for manual entry so UI works perfectly
        const components = [];
        if (fullBasic > 0) components.push({ code: 'basic', name: 'Basic Salary', type: 'EARNING', amount: fullBasic, showInPayslip: true });
        if (fullHra > 0) components.push({ code: 'hra', name: 'HRA', type: 'EARNING', amount: fullHra, showInPayslip: true });
        if (fullConveyance > 0) components.push({ code: 'conveyance', name: 'Conveyance / TA', type: 'EARNING', amount: fullConveyance, showInPayslip: true });
        if (fullMedical > 0) components.push({ code: 'medicalAllow', name: 'Medical Allowance', type: 'EARNING', amount: fullMedical, showInPayslip: true });
        if (fullSpecial > 0) components.push({ code: 'specialAllow', name: 'Special Allowance', type: 'EARNING', amount: fullSpecial, showInPayslip: true });
        if (fullOther > 0) components.push({ code: 'otherAllow', name: 'Other Allowances', type: 'EARNING', amount: fullOther, showInPayslip: true });

        if (lopDeductionAmount > 0) components.push({ code: 'lop', name: 'Loss of Pay (Pro-rata)', type: 'DEDUCTION', amount: lopDeductionAmount, showInPayslip: true });
        if (pfEmp > 0) components.push({ code: 'pf_employee', name: 'PF (Employee)', type: 'DEDUCTION', amount: pfEmp, showInPayslip: true });
        if (esiEmp > 0) components.push({ code: 'esi_employee', name: 'ESI (Employee)', type: 'DEDUCTION', amount: esiEmp, showInPayslip: true });
        if (profTax > 0) components.push({ code: 'prof_tax', name: 'Professional Tax', type: 'DEDUCTION', amount: profTax, showInPayslip: true });
        if (s.tds > 0) components.push({ code: 'tds', name: 'TDS (monthly override)', type: 'DEDUCTION', amount: s.tds, showInPayslip: true });
        components.push(...customComps);

        const customEarningsDict: Record<string, number> = {};
        const customDedsDict: Record<string, number> = {};
        customComps.forEach(c => {
          if (c.type === 'EARNING') customEarningsDict[c.code] = c.amount;
          if (c.type === 'DEDUCTION') customDedsDict[c.code] = c.amount;
        });

        result = {
          components,
          earnings: { basic, hra, conveyance, medicalAllow, specialAllow, otherAllow, ...customEarningsDict },
          deductions: { pf_employee: pfEmp, esi_employee: esiEmp, prof_tax: profTax, tds: s.tds, lop: lopDeductionAmount, ...customDedsDict },
          gross: fullGross, contractualGross: s.grossSalary,
          totalDeductions: totalDed,
          inHandSalary: this.roundFinal(fullGross - totalDed),
          pfEmployee: pfEmp, pfEmployer: pfEmp, pfAdminCharge: 0,
          esiEmployee: esiEmp, esiEmployer: 0, profTax,
          miscCtc: 0, finalCtc: fullGross,
        };
      }

      // ── BUG 2 FIX: Late deduction uses FULL month basic, not pro-rated ────────
      // Late and LOP are independent deduction types.
      // LOP already reduced the salary via lopRatio.
      // Late deduction is additional penalty on top, using full basic as base.
      // ── BUG 2 FIX: Late deduction uses FULL month basic, not pro-rated ────────
      // Late and LOP are independent deduction types.
      // LOP already reduced the salary via lopRatio.
      // Late deduction is additional penalty on top, using full basic as base.
      const fullMonthBasic = s?.basic ?? (result.earnings['basic'] || 0); // contractual basic, not pro-rated
      let lateDeduction = dto.payrollMode === 'FULL_MONTH'
        ? 0  // no late deduction in FULL_MONTH mode
        : this.calcLateDeduction(lateCount, fullMonthBasic, latePolicy, workingDays);

      if (overriddenLateDed !== null) lateDeduction = overriddenLateDed;

      // ── Min hours deduction ───────────────────────────────────────────────────
      let minHoursDeduction = 0;
      let minHoursShortfall = 0;
      let minHoursRequired = 0;
      let totalMinutesRequired = 0;

      if (minHoursPolicy?.enabled && dto.payrollMode !== 'FULL_MONTH') {
        // Required hours = workingDays × shift.minHours (or fixed override)
        const requiredHoursPerMonth = minHoursPolicy.useShiftMinHours
          ? actualPresent * shiftMinHours
          : (workingDays > 0 ? (minHoursPolicy.fixedMonthlyHours ?? 0) * (actualPresent / workingDays) : 0);

        totalMinutesRequired = requiredHoursPerMonth * 60;
        minHoursRequired = requiredHoursPerMonth;
        const graceMinutes = (minHoursPolicy.graceHours ?? 5) * 60;

        const minCalc = this.calcMinHoursDeduction(
          totalMinutesWorked,
          totalMinutesRequired,
          graceMinutes,
          result.gross,
          workingDays,
          shiftMinHours,
        );
        minHoursDeduction = minCalc.deduction;
        minHoursShortfall = minCalc.shortfallHours;
      }
      if (overriddenMinHoursDed !== null) minHoursDeduction = overriddenMinHoursDed;

      // ── Absent Deduction (Includes standard LOP and Unapproved Penalty) ───────────────
      let unapprovedLeaveDeduction = 0;
      if (dto.payrollMode !== 'FULL_MONTH') {
        const perDayGross = workingDays > 0 ? ((s?.grossSalary ?? result.contractualGross ?? 0) / workingDays) : 0;
        
        // 1. Base deduction for all absent days (Approved Unpaid + Unapproved)
        const baseAbsentDeduction = lopDays * perDayGross;
        
        // 2. Extra penalty for unapproved days
        let extraPenalty = 0;
        if (unapprovedLeavePolicy?.enabled && unapprovedLeavePolicy.multiplier > 1.0) {
          extraPenalty = unapprovedLeaveDaysForPenalty * perDayGross * (unapprovedLeavePolicy.multiplier - 1.0);
        }
        
        unapprovedLeaveDeduction = baseAbsentDeduction + extraPenalty;
      }
      if (overriddenUnapprovedLeaveDed !== null) unapprovedLeaveDeduction = overriddenUnapprovedLeaveDed;

      // EXEMPTION CHECK: Reset specific deductions to 0 if employee is exempt
      if (exemptLateSet.has(emp.id)) {
        lateDeduction = 0;
      }
      if (exemptMinHoursSet.has(emp.id)) {
        minHoursDeduction = 0;
      }

      // ── Overtime Payment (New Logic based on OvertimeRequests) ────────────────
      let overtimePayment = 0;

      // Fetch APPROVED requests for this month
      const approvedOvertime = await this.prisma.overtimeRequest.findMany({
        where: { employeeId: emp.id, date: { gte: from, lte: to }, status: 'APPROVED' },
      });

      let totalOvertimeHours = approvedOvertime.reduce((sum, req) => sum + req.overtimeHours, 0);
      const overtimeCustom = dto.customComponents?.find((c: any) => c.code === 'overtime');

      if (overtimeCustom?.isDeleted) {
        overtimePayment = 0;
        totalOvertimeHours = 0;
        await this.prisma.overtimeRequest.updateMany({
          where: { employeeId: emp.id, date: { gte: from, lte: to }, status: 'APPROVED' },
          data: { status: 'REJECTED' }
        });
      } else if (overtimeCustom?.amount !== undefined) {
        overtimePayment = Number(overtimeCustom.amount);
      } else if (totalOvertimeHours > 0) {
        // Calculation Method: (Contractual Gross / Working Days / Shift Hours) * Overtime Hours
        const baseAmount = result.contractualGross || result.gross;
        const hourlyRate = (workingDays > 0 && shiftMinHours > 0) ? (baseAmount / workingDays / shiftMinHours) : 0;
        overtimePayment = this.roundFinal(totalOvertimeHours * hourlyRate);
      }

      if (overtimePayment > 0) {
        result.earnings['overtime'] = overtimePayment;
        result.gross = this.roundFinal(result.gross + overtimePayment);
        result.inHandSalary = this.roundFinal(result.inHandSalary + overtimePayment);
        result.components.push({ code: 'overtime', name: 'Overtime Pay', type: 'EARNING', amount: overtimePayment, showInPayslip: true, hours: totalOvertimeHours });
      }

      // Mark PENDING requests in this month as EXPIRED, and link APPROVED to this payroll run
      await this.prisma.overtimeRequest.updateMany({
        where: { employeeId: emp.id, date: { gte: from, lte: to }, status: 'PENDING' },
        data: { status: 'EXPIRED' }
      });

      // Link ALL overtime requests for this month to this payroll run to lock them from further edits
      await this.prisma.overtimeRequest.updateMany({
        where: { employeeId: emp.id, date: { gte: from, lte: to } },
        data: { payrollMonth: month, payrollYear: year }
      });

      // ── Expense Reimbursement ───────────────────────────────────────────────
      let expenseReimbursement = 0;

      // Fetch all APPROVED expenses not yet linked to a payroll
      const approvedExpenses = await this.prisma.expenseRequest.findMany({
        where: { employeeId: emp.id, status: 'APPROVED', payrollMonth: null, payrollYear: null },
      });

      const totalExpenses = approvedExpenses.reduce((sum, req) => sum + Number(req.amount), 0);
      const expenseCustom = dto.customComponents?.find((c: any) => c.code === 'expense_reimbursement');

      if (expenseCustom?.isDeleted) {
        expenseReimbursement = 0;
        // Don't reject, just leave them unlinked so they can be processed next month or manually settled
      } else if (expenseCustom?.amount !== undefined) {
        expenseReimbursement = Number(expenseCustom.amount);
      } else if (totalExpenses > 0) {
        expenseReimbursement = this.roundFinal(totalExpenses);
      }

      if (expenseReimbursement > 0) {
        result.earnings['expense_reimbursement'] = expenseReimbursement;
        result.gross = this.roundFinal(result.gross + expenseReimbursement);
        result.inHandSalary = this.roundFinal(result.inHandSalary + expenseReimbursement);
        result.components.push({ code: 'expense_reimbursement', name: 'Expense Reimbursement', type: 'EARNING', amount: expenseReimbursement, showInPayslip: true });
        
        if (!expenseCustom?.amount && !expenseCustom?.isDeleted) {
           // Link them to this payroll
           await this.prisma.expenseRequest.updateMany({
             where: { id: { in: approvedExpenses.map(e => e.id) } },
             data: { payrollMonth: month, payrollYear: year, status: 'REIMBURSED' }
           });
        }
      }

      // ── Final totals ──────────────────────────────────────────────────────────
      const additionalDeductions = lateDeduction + minHoursDeduction + unapprovedLeaveDeduction;
      // Notice: unapprovedLeaveDeduction is already inside result.totalDeductions from the block above
      const finalTotalDeductions = this.roundFinal(result.totalDeductions + additionalDeductions);
      const finalNetPay = Math.max(0, this.roundFinal(result.inHandSalary - additionalDeductions));

      if (lateDeduction > 0) {
        result.components.push({ code: 'late_deduction', name: 'Late Deduction', type: 'DEDUCTION', amount: lateDeduction, showInPayslip: true });
      } else if (overriddenLateDed === 0 || exemptLateSet.has(emp.id)) {
        result.components.push({ code: 'late_deduction', name: 'Late Deduction', type: 'DEDUCTION', amount: 0, showInPayslip: false, isDeleted: true });
      }

      if (minHoursDeduction > 0) {
        result.components.push({ code: 'min_hours_deduction', name: minHoursShortfall > 0 ? `Min Hours Deduction (${Math.round(minHoursShortfall * 10) / 10} hrs)` : 'Min Hours Deduction', type: 'DEDUCTION', amount: minHoursDeduction, showInPayslip: true });
      } else if (overriddenMinHoursDed === 0 || exemptMinHoursSet.has(emp.id)) {
        result.components.push({ code: 'min_hours_deduction', name: 'Min Hours Deduction', type: 'DEDUCTION', amount: 0, showInPayslip: false, isDeleted: true });
      }

      if (unapprovedLeaveDeduction > 0) {
        result.components.push({ code: 'unapproved_leave_deduction', name: 'Absent', type: 'DEDUCTION', amount: unapprovedLeaveDeduction, showInPayslip: true });
      } else if (overriddenUnapprovedLeaveDed === 0) {
        result.components.push({ code: 'unapproved_leave_deduction', name: 'Absent', type: 'DEDUCTION', amount: 0, showInPayslip: false, isDeleted: true });
      }

      const knownEarnings = ['basic', 'hra', 'ta', 'conveyance', 'medical', 'special', 'remainder', 'special_allowance'];
      const calculatedOtherAllow = result.components
        .filter(c => c.type === 'EARNING' && !knownEarnings.includes(c.code))
        .reduce((sum, c) => sum + c.amount, 0) + (result.earnings['otherAllow'] ?? 0);

      estimateTotalBasic += result.earnings['basic'] ?? 0;
      estimateTotalAllowances += (result.earnings['hra'] ?? 0) + 
        (result.earnings['ta'] ?? result.earnings['conveyance'] ?? 0) + 
        (result.earnings['medical'] ?? 0) + 
        (result.earnings['special'] ?? result.earnings['remainder'] ?? result.earnings['special_allowance'] ?? 0);
      estimateTotalOtherEarnings += calculatedOtherAllow;
      estimateTotalDeductions += finalTotalDeductions;

      processed.push({
        id: emp.id, name: `${emp.firstName} ${emp.lastName}`,
        netPay: finalNetPay, lateCount, lateDeduction,
        minHoursDeduction, shortfallHours: minHoursShortfall,
      });

      if (dto.estimateOnly) continue;

      const record = await this.prisma.payrollRecord.upsert({
        where: { employeeId_year_month: { employeeId: emp.id, year, month } },
        update: {
          workingDays, presentDays, lopDays,
          basic: result.earnings['basic'] ?? 0,
          hra: result.earnings['hra'] ?? 0,
          conveyance: result.earnings['ta'] ?? result.earnings['conveyance'] ?? 0,
          medicalAllow: result.earnings['medical'] ?? 0,
          specialAllow: result.earnings['special'] ?? result.earnings['remainder'] ?? result.earnings['special_allowance'] ?? 0,
          otherAllow: calculatedOtherAllow,
          grossEarnings: result.gross,
          pfDeduction: result.pfEmployee,
          esiDeduction: result.esiEmployee,
          profTax: result.profTax,
          tds: s?.tds ?? (result.deductions['tds'] || 0),
          lateDeduction,
          minHoursDeduction,
          unapprovedLeaveDeduction,
          otherDeductions: additionalDeductions,
          totalDeductions: finalTotalDeductions,
          netPay: finalNetPay,
          totalMinutesWorked,
          minHoursRequired,
          lateCount,
          componentSnapshot: result.components as any,
          status: 'CALCULATED', processedAt: new Date(),
        },
        create: {
          employeeId: emp.id, orgId, month, year,
          workingDays, presentDays, lopDays,
          basic: result.earnings['basic'] ?? 0,
          hra: result.earnings['hra'] ?? 0,
          conveyance: result.earnings['ta'] ?? result.earnings['conveyance'] ?? 0,
          medicalAllow: result.earnings['medical'] ?? 0,
          specialAllow: result.earnings['special'] ?? result.earnings['remainder'] ?? result.earnings['special_allowance'] ?? 0,
          otherAllow: calculatedOtherAllow,
          grossEarnings: result.gross,
          pfDeduction: result.pfEmployee,
          esiDeduction: result.esiEmployee,
          profTax: result.profTax,
          tds: s?.tds ?? (result.deductions['tds'] || 0),
          lateDeduction,
          minHoursDeduction,
          unapprovedLeaveDeduction,
          otherDeductions: additionalDeductions,
          totalDeductions: finalTotalDeductions,
          netPay: finalNetPay,
          totalMinutesWorked,
          minHoursRequired,
          lateCount,
          componentSnapshot: result.components as any,
          status: 'CALCULATED', processedAt: new Date(),
        },
      });

      // Save granular PayrollRecordItems
      if (record?.id && result.components?.length) {
        await this.prisma.payrollRecordItem.deleteMany({
          where: { payrollRecordId: record.id },
        }).catch(() => null);

        await this.prisma.payrollRecordItem.createMany({
          data: result.components.map((c: any, idx: number) => ({
            payrollRecordId: record.id,
            componentCode: c.code,
            componentName: c.name,
            componentType: c.type === 'EARNING' ? 'EARNING' : 'EMPLOYEE_DEDUCTION',
            calculationType: c.calcType || 'FIXED',
            amount: c.amount,
            taxableAmount: c.type === 'EARNING' ? c.amount : 0,
            sortOrder: (idx + 1) * 10,
          })),
        }).catch(() => null);
      }

      if (emp.userId) {
        await this.notifications.createNotification({
          orgId,
          recipientId: emp.userId,
          title: 'Payslip Generated',
          message: `Your payslip for ${new Date(year, month - 1).toLocaleString('default', { month: 'long' })} ${year} is ready.`,
          type: 'PAYSLIP_GENERATED',
          link: '/payroll/my'
        }).catch(e => console.error('Notification error', e));
      }
    }

    if (dto.estimateOnly) {
      return {
        estimateOnly: true,
        totalBasic: estimateTotalBasic,
        totalAllowances: estimateTotalAllowances,
        totalOtherEarnings: estimateTotalOtherEarnings,
        totalDeductions: estimateTotalDeductions,
        totalNet: estimateTotalBasic + estimateTotalAllowances + estimateTotalOtherEarnings - estimateTotalDeductions,
        processed: processed.length,
        skipped: skipped.length,
      };
    }

    return {
      message: `Payroll processed: ${processed.length} employees, ${skipped.length} skipped`,
      processed: processed.length, skipped: skipped.length,
      skippedList: skipped, month, year,
    };
  }

  async getPayrollRecords(orgId: string, month: number, year: number, page = 1, limit = 30) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.payrollRecord.findMany({
        where: { orgId, month, year }, skip, take: limit,
        include: {
          employee: {
            select: {
              id: true, firstName: true, lastName: true, employeeCode: true,
              profilePhoto: true, department: { select: { name: true } },
            },
          },
        },
        orderBy: { employee: { firstName: 'asc' } },
      }),
      this.prisma.payrollRecord.count({ where: { orgId, month, year } }),
    ]);
    const summary = await this.prisma.payrollRecord.aggregate({
      where: { orgId, month, year },
      _sum: { grossEarnings: true, totalDeductions: true, netPay: true },
    });
    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      summary: {
        totalGross: this.roundFinal(summary._sum.grossEarnings ?? 0),
        totalDeductions: this.roundFinal(summary._sum.totalDeductions ?? 0),
        totalNet: this.roundFinal(summary._sum.netPay ?? 0),
      },
    };
  }

  async getEmployeePayslip(employeeId: string, month: number, year: number) {
    const record = await this.prisma.payrollRecord.findUnique({
      where: { employeeId_year_month: { employeeId, year, month } },
      include: {
        employee: {
          select: {
            firstName: true, lastName: true, employeeCode: true, email: true, joiningDate: true,
            department: { select: { name: true } },
            designation: { select: { name: true } },
            org: {
              select: {
                name: true, logoUrl: true, address: true, city: true, state: true,
                country: true, pincode: true, phone: true, email: true, website: true,
                cinNumber: true, gstNumber: true, panNumber: true, epfNumber: true, esiNumber: true,
              },
            },
            pfSettings: true,
          },
        },
      },
    });
    if (!record) throw new NotFoundException('Payslip not found for this period');
    return record;
  }

  async markAsPaid(orgId: string, month: number, year: number, employeeIds?: string[]) {
    const where: any = { orgId, month, year, status: { in: ['CALCULATED', 'APPROVED'] } };
    if (employeeIds?.length) where.employeeId = { in: employeeIds };
    const result = await this.prisma.payrollRecord.updateMany({ where, data: { status: 'PAID', processedAt: new Date() } });

    // Send payslip emails
    try {
      const affectedRecords = await this.prisma.payrollRecord.findMany({
        where: { orgId, month, year, status: 'PAID', processedAt: { not: null } },
        select: { employeeId: true }
      });
      const affectedEmployeeIds = affectedRecords.map(r => r.employeeId);
      
      const employees = await this.prisma.employee.findMany({
        where: { id: { in: affectedEmployeeIds } },
        select: { id: true, firstName: true, personalEmail: true, user: { select: { email: true, emailPreferences: true } } }
      });

      const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { logoUrl: true, name: true } });
      const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'long' });
      const monthStr = `${monthName} ${year}`;
      
      for (const emp of employees) {
        const prefs: any = emp.user?.emailPreferences || {};
        const sendsPayslip = String(prefs.payslips) !== 'false';
        
        if (sendsPayslip) {
          let targetEmails: string[] = [];
          if (prefs.preferredEmail === 'PERSONAL' && emp.personalEmail) {
            targetEmails.push(emp.personalEmail);
          } else if (prefs.preferredEmail === 'BOTH') {
            if (emp.user?.email) targetEmails.push(emp.user.email);
            if (emp.personalEmail) targetEmails.push(emp.personalEmail);
          } else {
            if (emp.user?.email) targetEmails.push(emp.user.email);
          }
          
          targetEmails = [...new Set(targetEmails)];
          
          for (const email of targetEmails) {
            this.emailService.sendPayslipEmail({
              to: email,
              employeeName: emp.firstName,
              month: monthStr,
              actionUrl: `${process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001'}/payroll/payslips`,
              logoUrl: org?.logoUrl ?? undefined,
              companyName: org?.name ?? undefined
            }).catch(e => console.error('Failed to send payslip email:', e));
          }
        }
      }
    } catch (error) {
      console.error('Error sending payslip emails:', error);
    }

    return { message: `${result.count} payroll${result.count !== 1 ? 's' : ''} marked as paid` };
  }

  async markAsUnpaid(orgId: string, month: number, year: number, employeeIds?: string[]) {
    const where: any = { orgId, month, year, status: 'PAID' };
    if (employeeIds?.length) where.employeeId = { in: employeeIds };
    const result = await this.prisma.payrollRecord.updateMany({ where, data: { status: 'CALCULATED', processedAt: null } });
    return { message: `${result.count} payroll${result.count !== 1 ? 's' : ''} reverted to Calculated` };
  }

  async getMyPayslips(employeeId: string) {
    return this.prisma.payrollRecord.findMany({
      where: { employeeId, status: { in: ['CALCULATED', 'APPROVED', 'PAID'] } },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      take: 24,
    });
  }

  async getPayrollStats(orgId: string, month?: number, year?: number) {
    const now = new Date();
    const y = year || now.getFullYear();
    const m = month || now.getMonth() + 1;

    const [current, ytd, headcount, totalActive] = await Promise.all([
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: y, month: m },
        _sum: { netPay: true, grossEarnings: true, totalDeductions: true },
        _count: { id: true },
      }),
      this.prisma.payrollRecord.aggregate({
        where: { orgId, year: y },
        _sum: { netPay: true },
      }),
      this.prisma.salaryStructure.count({ where: { orgId } }),
      this.prisma.employee.count({ where: { orgId, status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] } } }),
    ]);

    return {
      // Current selected month stats
      totalNet: this.roundFinal(current._sum.netPay ?? 0),
      totalGross: this.roundFinal(current._sum.grossEarnings ?? 0),
      totalDeductions: this.roundFinal(current._sum.totalDeductions ?? 0),
      employeesOnPayroll: current._count.id,
      // Year context
      ytdTotal: this.roundFinal(ytd._sum.netPay ?? 0),
      structuresConfigured: headcount,
      activeEmployees: totalActive,
      // Coverage %
      coveragePct: totalActive > 0 ? Math.round((current._count.id / totalActive) * 100) : 0,
    };
  }

  private checkIsWorkDay(date: Date, policy: any, holidaySet: Set<string>, specialSet?: Set<string>): boolean {
    const dateStr = date.toISOString().split('T')[0];
    if (specialSet?.has(dateStr)) return true;
    if (holidaySet.has(dateStr)) return false;

    if (!policy) {
      const dow = date.getDay();
      return dow !== 0 && dow !== 6;
    }

    const daysMap: Record<number, string> = {
      0: 'SUNDAY', 1: 'MONDAY', 2: 'TUESDAY', 3: 'WEDNESDAY', 4: 'THURSDAY', 5: 'FRIDAY', 6: 'SATURDAY',
    };
    const dayName = daysMap[date.getDay()];

    if (!policy.workingDays.includes(dayName)) return false;

    if (dayName === 'SATURDAY' && policy.weekendType === 'ALTERNATE_SATURDAY') {
      const satIndex = Math.ceil(date.getDate() / 7);
      if (policy.offSaturdays.includes(satIndex)) return false;
    }

    return true;
  }
}
