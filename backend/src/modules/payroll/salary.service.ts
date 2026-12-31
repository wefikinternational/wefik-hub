import { dayKey, isWorkDate } from "../../common/work-calendar";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import {
  SalaryEngineService,
  CalculationComponentItem,
} from "./salary-engine.service";
import { SalaryMigrationService } from "./salary-migration.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  CreateSalaryComponentMasterDto,
  UpdateSalaryComponentMasterDto,
} from "./dto/salary-component-master.dto";
import {
  CreateSalaryTemplateV2Dto,
  CreateTemplateVersionDto,
} from "./dto/salary-template-v2.dto";
import {
  CreateSalaryRevisionV2Dto,
  AssignSalaryTemplateDto,
  BulkAssignSalaryTemplateDto,
  CalculateSalaryPreviewDto,
} from "./dto/salary-revision-v2.dto";
import { RunPayrollV2Dto } from "./dto/run-payroll-v2.dto";
import {
  DEFAULT_STATUTORY_CONFIG,
  mergeStatutoryConfig,
  statutoryModelOf,
  validateStatutoryConfig,
} from "./statutory.config";
import {
  RevisionStatus,
  SalaryComponentType,
  ComponentCalcType,
  Prisma,
} from "@prisma/client";

@Injectable()
export class SalaryService {
  constructor(
    private prisma: PrismaService,
    private salaryEngine: SalaryEngineService,
    private salaryMigration: SalaryMigrationService,
    private notifications: NotificationsService,
  ) {}

  // ── Component Master Methods ─────────────────────────────────────────────

  async getComponents(orgId: string) {
    return this.prisma.salaryComponentMaster.findMany({
      where: { orgId, isActive: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  async createComponent(orgId: string, dto: CreateSalaryComponentMasterDto) {
    const code = dto.code.toLowerCase().trim();
    const existing = await this.prisma.salaryComponentMaster.findUnique({
      where: { orgId_code: { orgId, code } },
    });

    if (existing) {
      if (!existing.isActive) {
        return this.prisma.salaryComponentMaster.update({
          where: { id: existing.id },
          data: {
            name: dto.name,
            description: dto.description,
            type: dto.type,
            calcType: dto.calcType,
            defaultFormulaValue: dto.defaultFormulaValue ?? 0,
            formula: dto.formula,
            frequency: dto.frequency ?? "MONTHLY",
            taxable: dto.taxable ?? true,
            includeInPFWage: dto.includeInPFWage ?? false,
            includeInESIWage: dto.includeInESIWage ?? false,
            mandatory: dto.mandatory ?? false,
            showInPayslip: dto.showInPayslip ?? true,
            statutoryType: dto.statutoryType as any,
            sortOrder: dto.sortOrder ?? 0,
            roundTo: (dto as any).roundTo ?? null,
            isActive: true,
          },
        });
      }
      throw new BadRequestException(
        `Component with code '${code}' already exists`,
      );
    }

    return this.prisma.salaryComponentMaster.create({
      data: {
        orgId,
        code: dto.code.toLowerCase().trim(),
        name: dto.name,
        description: dto.description,
        type: dto.type,
        calcType: dto.calcType,
        defaultFormulaValue: dto.defaultFormulaValue ?? 0,
        formula: dto.formula,
        frequency: dto.frequency ?? "MONTHLY",
        taxable: dto.taxable ?? true,
        includeInPFWage: dto.includeInPFWage ?? false,
        includeInESIWage: dto.includeInESIWage ?? false,
        mandatory: dto.mandatory ?? false,
        showInPayslip: dto.showInPayslip ?? true,
        statutoryType: dto.statutoryType as any,
        sortOrder: dto.sortOrder ?? 0,
        roundTo: (dto as any).roundTo ?? null,
      },
    });
  }

  async updateComponent(
    orgId: string,
    id: string,
    dto: UpdateSalaryComponentMasterDto,
  ) {
    const component = await this.prisma.salaryComponentMaster.findUnique({
      where: { id },
    });
    if (!component || component.orgId !== orgId) {
      throw new NotFoundException("Salary component not found");
    }

    return this.prisma.salaryComponentMaster.update({
      where: { id },
      data: { ...dto },
    });
  }

  async deleteComponent(orgId: string, id: string) {
    const component = await this.prisma.salaryComponentMaster.findUnique({
      where: { id },
    });
    if (!component || component.orgId !== orgId) {
      throw new NotFoundException("Salary component not found");
    }

    return this.prisma.salaryComponentMaster.delete({
      where: { id },
    });
  }

  async clearAllComponents(orgId: string) {
    return this.prisma.salaryComponentMaster.deleteMany({
      where: { orgId },
    });
  }

  async resetDefaultComponents(orgId: string) {
    await this.prisma.salaryComponentMaster.deleteMany({ where: { orgId } });
    return this.salaryMigration.seedMasterComponentsForOrg(orgId);
  }

  // ── Template V2 Methods ──────────────────────────────────────────────────

  async getTemplates(orgId: string) {
    // First visit: create the standard component library and the four standard templates
    // (Full Time No PF / With PF, Contractual, Internship) built on the in-hand formula.
    if ((await this.prisma.salaryTemplate.count({ where: { orgId } })) === 0) {
      try {
        await this.salaryMigration.seedMasterComponentsForOrg(orgId);
        await this.seedDefaultTemplates(orgId);
      } catch (err: any) {
        console.warn(`Default template seeding skipped: ${err?.message}`);
      }
    }
    return this.prisma.salaryTemplate.findMany({
      where: { orgId },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: {
            items: {
              include: { componentMaster: true },
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async getTemplateById(orgId: string, id: string, db: any = this.prisma) {
    const template = await (db || this.prisma).salaryTemplate.findUnique({
      where: { id },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          include: {
            items: {
              include: { componentMaster: true },
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
    });

    if (!template || template.orgId !== orgId) {
      throw new NotFoundException("Salary template not found");
    }

    return template;
  }

  async createTemplateV2(orgId: string, dto: CreateSalaryTemplateV2Dto) {
    const hasPf =
      dto.pfEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "PF");
    const hasEsi =
      dto.esiEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "ESI");
    const hasProfTax =
      dto.profTaxEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "PROFESSIONAL_TAX");

    return this.prisma.$transaction(async (tx) => {
      const template = await tx.salaryTemplate.create({
        data: {
          orgId,
          name: dto.name,
          description: dto.description,
          pfEnabled: Boolean(hasPf),
          esiEnabled: Boolean(hasEsi),
          profTaxEnabled: Boolean(hasProfTax),
        },
      });

      const version = await tx.salaryTemplateVersion.create({
        data: {
          templateId: template.id,
          versionNumber: 1,
          changeNotes: "Initial version",
          items: {
            create: dto.items.map((item, idx) => ({
              componentMasterId: item.componentMasterId,
              code: item.code,
              name: item.name,
              type: item.type,
              calcType: item.calcType,
              value: item.value,
              basisComponentId: item.basisComponentId,
              formula: item.formula,
              minValue: item.minValue,
              maxValue: item.maxValue,
              taxable: item.taxable ?? true,
              includeInPFWage: item.includeInPFWage ?? false,
              includeInESIWage: item.includeInESIWage ?? false,
              mandatory: item.mandatory ?? false,
              showInPayslip: item.showInPayslip ?? true,
              statutoryType: (item.statutoryType as any) || null,
              sortOrder: item.sortOrder ?? (idx + 1) * 10,
              roundTo: (item as any).roundTo ?? null,
            })),
          },
        },
      });

      await tx.salaryTemplate.update({
        where: { id: template.id },
        data: { activeVersionId: version.id },
      });

      return this.getTemplateById(orgId, template.id, tx);
    });
  }

  /**
   * Seed the four standard salary structures (idempotent by template name).
   * Input is the CTC. The engine solves the gross so that gross + PT + PF admin (+ PF/ESI shares when paid
   * on top) + Misc company expense = CTC; then Basic = 57% of gross (rounded), HRA = 40% of Basic (rounded),
   * Travel Allowance = balance. PF / ESI / PT are computed by the engine from the template flags.
   */
  async seedDefaultTemplates(orgId: string) {
    const earnings = (
      basicPct: number,
      withAllowances: boolean,
      label = "Basic",
    ) => {
      const items: any[] = [
        {
          code: "basic",
          name: label,
          type: "EARNING",
          calcType: "PERCENT_OF_GROSS",
          value: basicPct,
          includeInPFWage: true,
          includeInESIWage: true,
          mandatory: true,
          roundTo: 0,
          sortOrder: 10,
        },
      ];
      if (withAllowances) {
        items.push(
          {
            code: "hra",
            name: "House Rent Allowance",
            type: "EARNING",
            calcType: "PERCENT_OF_BASIC",
            value: 40,
            includeInESIWage: true,
            roundTo: 0,
            sortOrder: 20,
          },
          {
            code: "ta",
            name: "Travel Allowance",
            type: "EARNING",
            calcType: "REMAINDER",
            value: 0,
            includeInESIWage: true,
            sortOrder: 30,
          },
        );
      }
      return items;
    };
    const misc = {
      code: "misc",
      name: "Miscellaneous Company Expenses",
      type: "CTC_DEDUCTION",
      calcType: "FIXED",
      value: 2500,
      showInPayslip: true,
      sortOrder: 110,
    };
    const defs: any[] = [
      {
        name: "Full Time - No PF",
        description: "Full-time structure without PF/ESI (PT applies)",
        pfEnabled: false,
        esiEnabled: false,
        profTaxEnabled: true,
        items: [...earnings(57, true), misc],
      },
      {
        name: "Full Time - With PF",
        description:
          "Full-time structure with PF and ESI (when eligible) and PT",
        pfEnabled: true,
        esiEnabled: true,
        profTaxEnabled: true,
        items: [...earnings(57, true), misc],
      },
      {
        name: "Contractual",
        description: "Contractual: Basic equals in-hand; no PF, ESI or PT",
        pfEnabled: false,
        esiEnabled: false,
        profTaxEnabled: false,
        items: earnings(100, false),
      },
      {
        name: "Internship",
        description: "Internship stipend; no PF, ESI or PT",
        pfEnabled: false,
        esiEnabled: false,
        profTaxEnabled: false,
        items: earnings(100, false, "Stipend"),
      },
    ];
    const existing = await this.prisma.salaryTemplate.findMany({
      where: { orgId },
      select: { name: true },
    });
    const have = new Set(existing.map((t) => t.name));
    const created: any[] = [];
    for (const d of defs) {
      if (have.has(d.name)) continue;
      created.push(await this.createTemplateV2(orgId, d as any));
    }
    return {
      created: created.length,
      skipped: defs.length - created.length,
      templates: created,
    };
  }

  async createTemplateVersion(
    orgId: string,
    templateId: string,
    dto: CreateTemplateVersionDto,
  ) {
    const template = await this.getTemplateById(orgId, templateId);
    const latestVersion = template.versions[0];
    const newVersionNumber = (latestVersion?.versionNumber || 0) + 1;

    const hasPf =
      dto.pfEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "PF");
    const hasEsi =
      dto.esiEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "ESI");
    const hasProfTax =
      dto.profTaxEnabled ??
      dto.items?.some((item: any) => item.statutoryType === "PROFESSIONAL_TAX");

    return this.prisma.$transaction(async (tx) => {
      const version = await tx.salaryTemplateVersion.create({
        data: {
          templateId: template.id,
          versionNumber: newVersionNumber,
          changeNotes: dto.changeNotes || `Version ${newVersionNumber}`,
          items: {
            create: dto.items.map((item, idx) => ({
              componentMasterId: item.componentMasterId,
              code: item.code,
              name: item.name,
              type: item.type,
              calcType: item.calcType,
              value: item.value,
              basisComponentId: item.basisComponentId,
              formula: item.formula,
              minValue: item.minValue,
              maxValue: item.maxValue,
              taxable: item.taxable ?? true,
              includeInPFWage: item.includeInPFWage ?? false,
              includeInESIWage: item.includeInESIWage ?? false,
              mandatory: item.mandatory ?? false,
              showInPayslip: item.showInPayslip ?? true,
              statutoryType: (item.statutoryType as any) || null,
              sortOrder: item.sortOrder ?? (idx + 1) * 10,
              roundTo: (item as any).roundTo ?? null,
            })),
          },
        },
      });

      await tx.salaryTemplate.update({
        where: { id: template.id },
        data: {
          activeVersionId: version.id,
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          pfEnabled: Boolean(hasPf),
          esiEnabled: Boolean(hasEsi),
          profTaxEnabled: Boolean(hasProfTax),
        },
      });

      return version;
    });
  }

  // ── Employee Salary & Revisions V2 ──────────────────────────────────────────

  /** Bug 9: throws unless the employee exists in the caller's organisation. */
  private async assertEmployeeInOrg(orgId: string, employeeId: string) {
    const e = await this.prisma.employee.findFirst({
      where: { id: employeeId, orgId },
      select: { id: true },
    });
    if (!e) throw new NotFoundException("Employee not found");
  }

  async getEmployeeSalary(
    orgId: string,
    employeeId: string,
    viewer?: { id: string; role: string; permissions?: string[] },
  ) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        orgId: true,
        userId: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        pfSettings: true,
      },
    });

    if (!employee || employee.orgId !== orgId) {
      throw new NotFoundException("Employee not found");
    }

    // Bug 9: an EMPLOYEE may only read their own salary, never a colleague's.
    // Everyone else needs payroll:view (admins carry ADMIN_OVERRIDE; API keys act as admin).
    if (viewer && viewer.id && employee.userId !== viewer.id) {
      const perms = viewer.permissions || [];
      const allowed =
        perms.includes("ADMIN_OVERRIDE") || perms.includes("payroll:view");
      if (!allowed)
        throw new ForbiddenException("You can only view your own salary");
    }

    // Find employee salary assignment
    const assignment = await this.prisma.employeeSalaryAssignment.findUnique({
      where: { employeeId },
      include: {
        template: {
          include: {
            activeVersion: {
              include: { items: true },
            },
          },
        },
        currentRevision: {
          include: {
            items: {
              orderBy: { sortOrder: "asc" },
            },
          },
        },
        revisions: {
          orderBy: { versionNumber: "desc" },
          include: {
            items: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    });

    return { employee, assignment: assignment ?? null };
  }

  async assignTemplateToEmployee(
    orgId: string,
    employeeId: string,
    dto: AssignSalaryTemplateDto,
  ) {
    await this.assertEmployeeInOrg(orgId, employeeId);
    const template = await this.getTemplateById(orgId, dto.templateId);
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { pfSettings: true },
    });
    const statutory = await this.getOrgStatutoryConfig(orgId);
    const prep = this.prepareAssignment(template, employee, dto.annualCtc, dto.effectiveFrom, statutory, dto.vpfAmount);
    return this.prisma.$transaction((tx) =>
      this.writeAssignment(tx, employeeId, template, prep, dto.annualCtc, dto.effectiveFrom, dto.reason, dto.vpfAmount),
    );
  }

  /**
   * Bulk assignment: one template for many employees, each with their own annual CTC.
   * dryRun returns the per-employee breakdown (or the reason it cannot be assigned) without saving.
   * A real run saves all rows in one transaction, and saves nothing if any row has a problem.
   */
  async bulkAssignTemplate(orgId: string, dto: BulkAssignSalaryTemplateDto) {
    const ids = dto.items.map((i) => i.employeeId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException("Each employee can appear only once.");
    }
    const template = await this.getTemplateById(orgId, dto.templateId);
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: ids }, orgId },
      include: { pfSettings: true },
    });
    const byId = new Map(employees.map((e) => [e.id, e]));
    const statutory = await this.getOrgStatutoryConfig(orgId);

    const rows = dto.items.map((item) => {
      const e: any = byId.get(item.employeeId);
      const base = {
        employeeId: item.employeeId,
        name: e ? `${e.firstName} ${e.lastName ?? ""}`.trim() : null,
        employeeCode: e?.employeeCode ?? null,
        annualCtc: item.annualCtc,
      };
      if (!e) return { ...base, ok: false, error: "Employee not found" };
      try {
        const prep = this.prepareAssignment(template, e, item.annualCtc, dto.effectiveFrom, statutory);
        const b: any = prep.breakdown;
        return {
          ...base,
          ok: true,
          prep,
          monthlyCtc: b.monthlyCtc,
          grossEarnings: b.grossEarnings,
          netPay: b.netPay,
          employeePf: b.employeePf,
          employerPf: b.employerPf,
          employeeEsi: b.employeeEsi,
          profTax: b.profTax,
          ctcGap: b.ctcGap ?? 0,
        };
      } catch (err: any) {
        return { ...base, ok: false, error: err?.message || "Cannot assign" };
      }
    });

    const failed = rows.filter((r) => !r.ok).length;
    const strip = (r: any) => {
      const { prep, ...rest } = r;
      return rest;
    };
    if (dto.dryRun || failed) {
      return { dryRun: !!dto.dryRun, saved: 0, failed, template: template.name, rows: rows.map(strip) };
    }

    await this.prisma.$transaction(
      async (tx) => {
        for (const r of rows as any[]) {
          await this.writeAssignment(tx, r.employeeId, template, r.prep, r.annualCtc, dto.effectiveFrom, dto.reason || "Bulk template assignment");
        }
      },
      { timeout: 120_000, maxWait: 20_000 },
    );
    return { dryRun: false, saved: rows.length, failed: 0, template: template.name, rows: rows.map(strip) };
  }

  /** Engine breakdown for one employee on a template (no writes). Throws a BadRequest when it cannot be assigned. */
  private prepareAssignment(
    template: any,
    employee: any,
    annualCtc: number,
    effectiveFrom: string,
    statutory: any,
    vpfAmount?: number,
  ) {
    const activeVersion =
      template.versions.find((v) => v.id === template.activeVersionId) ||
      template.versions[0];
    if (!activeVersion) {
      throw new BadRequestException("Selected template has no active version");
    }
    if (!(Number(annualCtc) > 0)) {
      throw new BadRequestException("Annual CTC must be more than 0");
    }

    // PF and ESI are independent. An employee may opt in to one and not the other:
    // the template's flag only takes effect for the statutory scheme(s) they opted in to.
    // Without any settings record we cannot tell, so ask HR to set it up first.
    if ((template.pfEnabled || template.esiEnabled) && !employee?.pfSettings) {
      throw new BadRequestException(
        `Cannot assign template '${template.name}': set the employee's PF / ESI settings (opt-in) first.`,
      );
    }
    const pfOptIn = Boolean(employee?.pfSettings?.pfOptIn);
    const esiOptIn = Boolean(employee?.pfSettings?.esiOptIn);

    const calcItems: CalculationComponentItem[] = activeVersion.items.map(
      (i) => ({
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
        roundTo: (i as any).roundTo ?? undefined,
        showInPayslip: i.showInPayslip,
      }),
    );

    const breakdown = this.salaryEngine.calculateSalary(
      annualCtc,
      calcItems,
      {
        pfEnabled: Boolean(template.pfEnabled && pfOptIn),
        esiEnabled: Boolean(template.esiEnabled && esiOptIn),
        profTaxEnabled: Boolean(template.profTaxEnabled),
        statutory,
        period: this.periodOf(effectiveFrom),
        inputMode: "CTC",
      },
      1.0,
      vpfAmount ?? 0,
    );
    return { activeVersion, pfOptIn, breakdown };
  }

  private async writeAssignment(
    tx: any,
    employeeId: string,
    template: any,
    prep: { activeVersion: any; pfOptIn: boolean; breakdown: any },
    annualCtc: number,
    effectiveFrom: string,
    reason?: string,
    vpfAmount?: number,
  ) {
    const versionNumber =
      (await tx.salaryRevisionV2.count({ where: { employeeId } })) + 1;
    const assignment = await tx.employeeSalaryAssignment.upsert({
      where: { employeeId },
      create: { employeeId, templateId: template.id },
      update: { templateId: template.id },
    });

    const revision = await tx.salaryRevisionV2.create({
      data: {
        assignmentId: assignment.id,
        employeeId,
        versionNumber,
        effectiveFrom: new Date(effectiveFrom),
        annualCtc,
        monthlyCtc: annualCtc / 12,
        templateId: template.id,
        templateVersionId: prep.activeVersion.id,
        pfOptIn: prep.pfOptIn,
        vpfAmount: vpfAmount ?? 0,
        reason: reason || "Template Assignment",
        status: RevisionStatus.APPROVED,
        approvedAt: new Date(),
        items: {
          // Statutory lines (PF/ESI/PT/admin) are recomputed every payroll run on earned wages,
          // so only salary components are frozen into the revision.
          create: prep.breakdown.items
            .filter((item) => !item.isStatutory)
            .map((item) => ({
              componentMasterId: item.componentId,
              code: item.code,
              name: item.name,
              type: item.type,
              calcType: item.calcType,
              monthlyAmount: item.fullMonthlyAmount,
              annualAmount: item.fullMonthlyAmount * 12,
              taxable: item.taxableAmount > 0,
              includeInPFWage: item.includeInPFWage,
              includeInESIWage: item.includeInESIWage,
              showInPayslip: item.showInPayslip,
              sortOrder: item.sortOrder,
            })),
        },
      },
    });

    await tx.employeeSalaryAssignment.update({
      where: { id: assignment.id },
      data: { currentRevisionId: revision.id },
    });
    return { assignment, revision, breakdown: prep.breakdown };
  }

  async createSalaryRevision(
    orgId: string,
    employeeId: string,
    dto: CreateSalaryRevisionV2Dto,
  ) {
    await this.assertEmployeeInOrg(orgId, employeeId);
    const existingRevisionsCount = await this.prisma.salaryRevisionV2.count({
      where: { employeeId },
    });
    const versionNumber = existingRevisionsCount + 1;

    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.employeeSalaryAssignment.upsert({
        where: { employeeId },
        create: {
          employeeId,
          templateId: dto.templateId ?? null,
        },
        update: {
          templateId: dto.templateId ?? null,
        },
      });

      const revision = await tx.salaryRevisionV2.create({
        data: {
          assignmentId: assignment.id,
          employeeId,
          versionNumber,
          effectiveFrom: new Date(dto.effectiveFrom),
          annualCtc: dto.annualCtc,
          monthlyCtc: dto.annualCtc / 12,
          templateId: dto.templateId ?? null,
          templateVersionId: dto.templateVersionId ?? null,
          pfOptIn: dto.pfOptIn ?? true,
          vpfAmount: dto.vpfAmount ?? 0,
          reason: dto.reason || `Salary revision v${versionNumber}`,
          documentUrl: dto.documentUrl,
          status: RevisionStatus.APPROVED,
          approvedAt: new Date(),
          items: {
            create: dto.items.map((item) => ({
              componentMasterId: item.componentMasterId,
              code: item.code,
              name: item.name,
              type: item.type,
              calcType: item.calcType,
              monthlyAmount: item.monthlyAmount,
              annualAmount: item.annualAmount || item.monthlyAmount * 12,
              taxable: item.taxable ?? true,
              includeInPFWage: item.includeInPFWage ?? false,
              includeInESIWage: item.includeInESIWage ?? false,
              showInPayslip: item.showInPayslip ?? true,
              sortOrder: item.sortOrder ?? 0,
            })),
          },
        },
      });

      await tx.employeeSalaryAssignment.update({
        where: { id: assignment.id },
        data: {
          currentRevisionId: revision.id,
        },
      });

      return revision;
    });
  }

  async calculateSalaryPreview(orgId: string, dto: CalculateSalaryPreviewDto) {
    let templateConfig: any = {
      pfEnabled: dto.pfEnabled ?? true,
      esiEnabled: dto.esiEnabled ?? true,
      profTaxEnabled: dto.profTaxEnabled ?? true,
    };
    let calcItems: CalculationComponentItem[] = [];

    if (dto.templateId) {
      const template = await this.getTemplateById(orgId, dto.templateId);
      const version = dto.templateVersionId
        ? template.versions.find((v) => v.id === dto.templateVersionId)
        : template.versions[0];

      if (version) {
        templateConfig = {
          pfEnabled: template.pfEnabled,
          esiEnabled: template.esiEnabled,
          profTaxEnabled: template.profTaxEnabled,
        };

        calcItems = version.items.map((i) => ({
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
          roundTo: (i as any).roundTo ?? undefined,
          showInPayslip: i.showInPayslip,
        }));
      }
    } else if (dto.customItems?.length) {
      calcItems = dto.customItems.map((i) => ({
        componentId: i.componentMasterId,
        code: i.code,
        name: i.name,
        type: i.type,
        calcType: i.calcType,
        value: Number(i.value ?? i.monthlyAmount ?? 0),
        basisComponentId: (i as any).basisComponentId || undefined,
        formula: i.formula || undefined,
        taxable: i.taxable,
        includeInPFWage: i.includeInPFWage,
        includeInESIWage: i.includeInESIWage,
        statutoryType: i.statutoryType || undefined,
        sortOrder: i.sortOrder,
        roundTo: (i as any).roundTo ?? undefined,
        showInPayslip: i.showInPayslip,
      }));
    } else {
      throw new BadRequestException(
        "Either templateId or customItems must be provided to preview salary calculation",
      );
    }

    const lopRatio =
      dto.totalWorkingDays && dto.lopDays !== undefined
        ? Math.max(
            0,
            (dto.totalWorkingDays - dto.lopDays) / dto.totalWorkingDays,
          )
        : 1.0;

    return this.salaryEngine.calculateSalary(
      dto.annualCtc,
      calcItems,
      {
        ...templateConfig,
        statutory: await this.getOrgStatutoryConfig(orgId),
        inputMode: "CTC",
      },
      lopRatio,
    );
  }

  // ── Run Payroll V2 Engine ──────────────────────────────────────────────────

  /** Org-level statutory overrides (PF ceilings, PT slabs, ESI ceiling ...) merged over defaults in the engine */
  private async getOrgStatutoryConfig(orgId: string): Promise<any | undefined> {
    const org: any = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { statutoryConfig: true },
    });
    return (org?.statutoryConfig as any) || undefined;
  }

  /** Settings screen: the rules in force (defaults merged with the org's saved values). */
  async getStatutorySettings(orgId: string) {
    const saved = await this.getOrgStatutoryConfig(orgId);
    const config = mergeStatutoryConfig(saved);
    return {
      config,
      defaults: DEFAULT_STATUTORY_CONFIG,
      customised: !!saved,
      model: statutoryModelOf(config),
    };
  }

  /** Saves the whole statutory config for the org (validated). Used by the next payroll run and new assignments. */
  async saveStatutorySettings(orgId: string, body: any) {
    let config;
    try {
      config = validateStatutoryConfig(body);
    } catch (e: any) {
      throw new BadRequestException(e?.message || "Invalid statutory settings");
    }
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { statutoryConfig: config as any },
    });
    return this.getStatutorySettings(orgId);
  }

  /** Back to the built-in defaults (the org's saved values are removed). */
  async resetStatutorySettings(orgId: string) {
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { statutoryConfig: Prisma.DbNull },
    });
    return this.getStatutorySettings(orgId);
  }

  private periodOf(date: string | Date) {
    const d = new Date(date);
    return isNaN(d.getTime())
      ? undefined
      : { year: d.getFullYear(), month: d.getMonth() + 1 };
  }

  private roundFinal(n: number) {
    return Math.round(n * 100) / 100;
  }

  /** Working day per the org WorkPolicy, holidays and special working days (see common/work-calendar.ts). */
  private checkIsWorkDay(
    date: Date,
    workPolicy: any,
    holidaySet: Set<string>,
    specialSet: Set<string>,
  ): boolean {
    return isWorkDate(date, workPolicy, holidaySet, specialSet);
  }

  private calcLateDeduction(
    lateCount: number,
    basicSalary: number,
    policy: any,
    workingDays?: number,
  ): number {
    if (!policy?.enabled || lateCount <= 0) return 0;
    const deductible = Math.max(0, lateCount - (policy.graceLateCount ?? 3));
    if (deductible === 0) return 0;

    let amount = 0;
    if (policy.deductionMethod === "PERCENT_BASIC") {
      amount = (basicSalary * deductible * (policy.ratePercent ?? 1)) / 100;
    } else if (policy.deductionMethod === "PER_LATE_FIXED") {
      amount = deductible * (policy.fixedAmount ?? 0);
    } else if (policy.deductionMethod === "HALF_DAY_AFTER") {
      const halfDays =
        Math.floor(deductible / (policy.halfDayAfterN ?? 2)) * 0.5;
      const divisor = workingDays && workingDays > 0 ? workingDays : 26;
      amount = halfDays * (basicSalary / divisor);
    }

    if (policy.maxDeductionPercent > 0) {
      const cap = (basicSalary * policy.maxDeductionPercent) / 100;
      amount = Math.min(amount, cap);
    }
    return amount;
  }

  private calcMinHoursDeduction(
    totalMinutesWorked: number,
    requiredMinutes: number,
    graceMinutes: number,
    baseSalary: number,
    workingDays: number,
    shiftMinHours: number,
  ): {
    deduction: number;
    shortfallHours: number;
    requiredHours: number;
    workedHours: number;
  } {
    const workedHours = totalMinutesWorked / 60;
    const requiredHours = requiredMinutes / 60;
    const graceHours = graceMinutes / 60;
    const threshold = requiredHours - graceHours;
    const shortfallHours =
      workedHours >= threshold ? 0 : threshold - workedHours;
    if (shortfallHours <= 0)
      return { deduction: 0, shortfallHours: 0, requiredHours, workedHours };
    const hourlyRate =
      workingDays > 0 && shiftMinHours > 0
        ? baseSalary / (workingDays * shiftMinHours)
        : 0;
    const deduction = shortfallHours * hourlyRate;
    return { deduction, shortfallHours, requiredHours, workedHours };
  }

  async runPayrollV2(orgId: string, dto: RunPayrollV2Dto, runBy: string) {
    // 1. Auto-migrate legacy structures only when some still need it (bug 10: this used to run on every
    //    run/estimate and re-created any master components the admin had deleted).
    const pendingLegacy = await this.prisma.salaryStructure.count({
      where: {
        employee: {
          orgId,
          OR: [
            { salaryAssignment: null },
            { salaryAssignment: { currentRevisionId: null } },
          ],
        },
      },
    });
    if (pendingLegacy > 0) {
      await this.salaryMigration.migrateLegacySalaryStructures(orgId);
    }

    const { month, year } = dto;
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 0);
    to.setHours(23, 59, 59, 999);
    // Date-only bounds for @db.Date columns (attendance, leave, holiday, joining/exit, period). Prisma sends
    // the UTC calendar date of a Date, so local midnight on an IST server (18:30 UTC the day before) would
    // pull in the previous month's last day. `from`/`to` above stay local for the in-memory day loops.
    const dbFrom = new Date(Date.UTC(year, month - 1, 1));
    const dbTo = new Date(Date.UTC(year, month, 0));

    const existingRun = await this.prisma.payrollRun.findUnique({
      where: { orgId_year_month: { orgId, year, month } },
    });
    if (
      existingRun &&
      (existingRun.status === "APPROVED" || existingRun.status === "PAID") &&
      !dto.estimateOnly
    ) {
      throw new BadRequestException(
        `Payroll run for ${month}/${year} is ${existingRun.status} and cannot be modified.`,
      );
    }

    // Everyone employed during the month gets paid: active, on notice and on
    // leave, plus people who left during the month (paid up to their exit date).
    // Nobody who joins after the month or left before it.
    const where: any = {
      orgId,
      joiningDate: { lte: dbTo },
      OR: [
        { status: { in: ["ACTIVE", "ON_NOTICE", "ON_LEAVE"] }, OR: [{ exitDate: null }, { exitDate: { gte: dbFrom } }] },
        { status: { in: ["SEPARATED", "EXITED", "INACTIVE"] }, exitDate: { gte: dbFrom } },
      ],
    };
    if (dto.employeeIds?.length) where.id = { in: dto.employeeIds };

    const employees = await this.prisma.employee.findMany({
      where,
      include: {
        salaryAssignment: {
          include: {
            template: true,
            currentRevision: {
              include: { items: { orderBy: { sortOrder: "asc" } } },
            },
          },
        },
        pfSettings: true,
        department: { select: { name: true } },
        shiftAssignments: {
          where: { effectiveFrom: { lte: dbTo } },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
          include: { shift: true },
        },
      },
    });

    const holidays = await this.prisma.holiday.findMany({
      where: { orgId, date: { gte: dbFrom, lte: dbTo }, restricted: false },
      select: { date: true },
    });
    const holidaySet = new Set(
      holidays.map((h) => dayKey(h.date)),
    );

    const [
      latePolicy,
      minHoursPolicy,
      leavePolicies,
      unapprovedLeavePolicy,
      workPolicy,
      specialDays,
    ] = await Promise.all([
      this.prisma.lateDeductionPolicy
        .findUnique({ where: { orgId } })
        .catch(() => null),
      this.prisma.minHoursPolicy
        .findUnique({ where: { orgId } })
        .catch(() => null),
      this.prisma.leavePolicy.findMany({ where: { orgId } }).catch(() => []),
      this.prisma.unapprovedLeavePolicy
        .findUnique({ where: { orgId } })
        .catch(() => null),
      this.prisma.workPolicy.findUnique({ where: { orgId } }).catch(() => null),
      this.prisma.specialWorkingDay
        .findMany({
          where: { orgId, date: { gte: dbFrom, lte: dbTo } },
          select: { date: true },
        })
        .catch(() => []),
    ]);

    const specialSet = new Set(
      specialDays.map((s) => dayKey(s.date)),
    );
    const paidLeaveTypes = new Set(
      leavePolicies.filter((p) => p.isPaid).map((p) => p.leaveType),
    );
    paidLeaveTypes.add("COMP_OFF");
    paidLeaveTypes.add("OPTIONAL_HOLIDAY");
    paidLeaveTypes.add("Compensatory Leave");

    const exemptLateSet = new Set(dto.exemptLateArrivalIds || []);
    const exemptMinHoursSet = new Set(dto.exemptMinHoursIds || []);

    const processed: any[] = [];
    const skipped: any[] = [];
    const orgStatutory = await this.getOrgStatutoryConfig(orgId);

    let totalGross = 0;
    let totalEarnings = 0;
    let totalDeductions = 0;
    let totalNetPay = 0;
    let totalEmployeePf = 0;
    let totalEmployerPf = 0;
    let totalEmployeeEsi = 0;
    let totalEmployerEsi = 0;
    let totalProfTax = 0;

    let payrollRun: any = null;
    if (!dto.estimateOnly) {
      payrollRun = await this.prisma.payrollRun.upsert({
        where: { orgId_year_month: { orgId, year, month } },
        update: {
          status: "CALCULATED",
          processedBy: runBy,
          processedAt: new Date(),
        },
        create: {
          orgId,
          month,
          year,
          periodStart: dbFrom,
          periodEnd: dbTo,
          status: "CALCULATED",
          processedBy: runBy,
          processedAt: new Date(),
        },
      });
    }

    for (const emp of employees) {
      const assignment = emp.salaryAssignment;
      let revision = await this.prisma.salaryRevisionV2.findFirst({
        where: {
          employeeId: emp.id,
          status: "APPROVED",
          effectiveFrom: { lte: dbTo },
        },
        orderBy: { effectiveFrom: "desc" },
        include: { items: { orderBy: { sortOrder: "asc" } } },
      });

      if (!revision) {
        revision = assignment?.currentRevision;
      }

      if (!revision || !revision.items?.length) {
        skipped.push({
          id: emp.id,
          name: `${emp.firstName} ${emp.lastName}`,
          reason: "No active salary revision",
        });
        continue;
      }

      const existing = await this.prisma.payrollRecord.findUnique({
        where: { employeeId_year_month: { employeeId: emp.id, year, month } },
      });
      if (existing?.status === "PAID") {
        skipped.push({
          id: emp.id,
          name: `${emp.firstName} ${emp.lastName}`,
          reason: "Already paid",
        });
        continue;
      }

      const employeeShift = emp.shiftAssignments?.[0]?.shift;
      const shiftMinHours = employeeShift?.minHours ?? 8;

      let workingDays = 0;
      let activeWorkingDays = 0;
      let coreActiveWorkingDays = 0;

      const curFull = new Date(from);
      curFull.setHours(0, 0, 0, 0);
      const toEnd = new Date(to);
      toEnd.setHours(23, 59, 59, 999);

      while (curFull <= toEnd) {
        const isWorkDay = this.checkIsWorkDay(
          curFull,
          workPolicy,
          holidaySet,
          specialSet,
        );
        if (dto.payrollMode === "CALENDAR_DAYS" || isWorkDay) workingDays++;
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
          const isWorkDay = this.checkIsWorkDay(
            cur,
            workPolicy,
            holidaySet,
            specialSet,
          );
          if (dto.payrollMode === "CALENDAR_DAYS" || isWorkDay)
            activeWorkingDays++;
          if (isWorkDay) coreActiveWorkingDays++;
          cur.setDate(cur.getDate() + 1);
        }
      }

      let presentDays = 0;
      let actualPresent = 0;
      let lopDays = 0;
      let lateCount = 0;
      let unpaidApprovedLeaveDays = 0;
      let totalMinutesWorked = 0;

      // Dates covered by paid leave / comp-off (minutes logged on them are not counted as worked hours)
      const fullLeaveDates = new Set<string>();

      if (dto.payrollMode === "FULL_MONTH") {
        presentDays = activeWorkingDays;
        actualPresent = activeWorkingDays;
        lateCount = await this.prisma.attendance.count({
          where: {
            employeeId: emp.id,
            date: { gte: dbFrom, lte: dbTo },
            lateMark: true,
          },
        });
      } else {
        lateCount = await this.prisma.attendance.count({
          where: {
            employeeId: emp.id,
            date: { gte: dbFrom, lte: dbTo },
            lateMark: true,
          },
        });

        {
          // LOP_BASED / ACTUAL_DAYS / CALENDAR_DAYS: present days (half-days = 0.5) + paid leave / comp-off
          let leaveDaysInMonth = 0;

          const approvedLeaves = await this.prisma.leaveRequest.findMany({
            where: {
              employeeId: emp.id,
              status: "APPROVED",
              fromDate: { lte: dbTo },
              toDate: { gte: dbFrom },
            },
          });

          for (const l of approvedLeaves) {
            const isPaid = paidLeaveTypes.has(l.leaveType);
            const lStart = new Date(
              Math.max(
                from.getTime(),
                new Date(l.fromDate).getTime(),
                startDt.getTime(),
              ),
            );
            const lEnd = new Date(
              Math.min(
                to.getTime(),
                new Date(l.toDate).getTime(),
                endDt.getTime(),
              ),
            );

            if (lStart <= lEnd) {
              const d = new Date(lStart);
              while (d <= lEnd) {
                const ds = dayKey(d);
                if (isPaid) fullLeaveDates.add(ds);
                if (
                  this.checkIsWorkDay(d, workPolicy, holidaySet, specialSet)
                ) {
                  const dayVal = l.isHalfDay ? 0.5 : 1;
                  if (isPaid) leaveDaysInMonth += dayVal;
                  else unpaidApprovedLeaveDays += dayVal;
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
              where: {
                employeeId: emp.id,
                date: { gte: dbFrom, lte: dbTo },
                status: { in: ["PRESENT", "HALF_DAY"] },
              },
              select: { halfDay: true, date: true },
            });
            actualPresent = attRecords.reduce((sum, a) => {
              const dateStr = dayKey(a.date);
              const isWorkingDay = this.checkIsWorkDay(
                a.date,
                workPolicy,
                holidaySet,
                specialSet,
              );
              if (!isWorkingDay || fullLeaveDates.has(dateStr)) return sum;
              return sum + (a.halfDay ? 0.5 : 1);
            }, 0);
            presentDays = Math.min(
              coreActiveWorkingDays,
              actualPresent + leaveDaysInMonth,
            );
            lopDays = Math.max(
              0,
              coreActiveWorkingDays - actualPresent - leaveDaysInMonth,
            );
          }
        }
      }

      // Worked minutes: only days on which the employee was working (working day, within employment,
      // not covered by paid leave) so holiday / weekly-off / leave-day minutes do not offset a shortfall.
      {
        const minuteRows: Array<{ date: Date; totalMinutes: number | null }> =
          dto.attendanceSource === "TRACKER"
            ? await this.prisma.trackerAttendance.findMany({
                where: { employeeId: emp.id, date: { gte: dbFrom, lte: dbTo } },
                select: { date: true, totalMinutes: true },
              })
            : await this.prisma.attendance.findMany({
                where: { employeeId: emp.id, date: { gte: dbFrom, lte: dbTo } },
                select: { date: true, totalMinutes: true },
              });
        totalMinutesWorked = minuteRows.reduce((sum, r) => {
          const d = new Date(r.date);
          const ds = dayKey(d);
          if (
            !this.checkIsWorkDay(d, workPolicy, holidaySet, specialSet) ||
            fullLeaveDates.has(ds)
          )
            return sum;
          if (d < startDt || d > endDt) return sum;
          return sum + (r.totalMinutes ?? 0);
        }, 0);
      }

      let unapprovedLeaveDaysForPenalty = 0;
      if (unapprovedLeavePolicy?.enabled && dto.payrollMode !== "FULL_MONTH") {
        unapprovedLeaveDaysForPenalty = Math.max(
          0,
          lopDays - unpaidApprovedLeaveDays,
        );
      }

      // Bug 10: in CALENDAR_DAYS mode the denominator is every calendar day, so holidays and weekly offs
      // must count as paid days too; otherwise perfect attendance pays only (working days / calendar days).
      const paidDaysForRatio =
        dto.payrollMode === "CALENDAR_DAYS"
          ? Math.max(0, activeWorkingDays - lopDays)
          : presentDays;
      const lopRatio =
        workingDays > 0
          ? Math.max(0, Math.min(1, paidDaysForRatio / workingDays))
          : 1;

      // Statutory wage days = calendar days in the employment window minus LOP days
      // (present + holidays + weekly offs + paid leaves), as a share of days in month.
      const daysInMonth = new Date(year, month, 0).getDate();
      const windowDays = Math.max(
        0,
        Math.floor((endDt.getTime() - startDt.getTime()) / 86400000) + 1,
      );
      const wageDays = Math.max(0, windowDays - lopDays);
      const wageDaysRatio = Math.min(wageDays, daysInMonth) / daysInMonth;

      const template = assignment?.template;
      const engineConfig = {
        pfEnabled: Boolean(
          template?.pfEnabled && (emp.pfSettings?.pfOptIn ?? revision.pfOptIn),
        ),
        esiEnabled: Boolean(template?.esiEnabled && emp.pfSettings?.esiOptIn),
        profTaxEnabled: Boolean(template?.profTaxEnabled),
        statutory: orgStatutory,
        period: { year, month },
        wageDaysRatio,
      };

      const calcItems: CalculationComponentItem[] = revision.items.map((i) => ({
        componentId: i.componentMasterId || undefined,
        code: i.code,
        name: i.name,
        type: i.type,
        // Frozen monthly amount of a salary component; statutory lines are recomputed by the engine
        calcType: ComponentCalcType.FIXED,
        value: Number(i.monthlyAmount),
        statutoryType: (i as any).statutoryType || undefined,
        taxable: i.taxable,
        includeInPFWage: i.includeInPFWage,
        includeInESIWage: i.includeInESIWage,
        sortOrder: i.sortOrder,
        showInPayslip: i.showInPayslip,
      }));

      const breakdown = this.salaryEngine.calculateSalary(
        Number(revision.annualCtc),
        calcItems,
        engineConfig,
        lopRatio,
        Number(revision.vpfAmount) || 0,
      );

      let overriddenLateDed: number | null = null;
      let overriddenMinHoursDed: number | null = null;
      let overriddenUnapprovedLeaveDed: number | null = null;

      const carveEmployerShare = orgStatutory?.employerShareFromGross ?? false;
      const componentsSnapshot: Array<{
        code: string;
        name: string;
        type: "EARNING" | "DEDUCTION" | "EMPLOYER_CONTRIB";
        amount: number;
        calcType?: string;
        taxable?: boolean;
        showInPayslip?: boolean;
        source?: string;
        statutoryType?: string;
        remarks?: string;
        hours?: number;
      }> = breakdown.items.map((item) => ({
        code: item.code,
        name: item.name,
        // Employer PF/ESI are carved out of gross pay (employee take-home), so they show as deductions;
        // PF admin charge / PT are pure company cost and are not employee deductions.
        type:
          item.type === "EARNING"
            ? "EARNING"
            : item.type === "EMPLOYER_CONTRIBUTION" ||
                item.type === "CTC_DEDUCTION"
              ? carveEmployerShare &&
                ["pf_employer", "esi_employer"].includes(item.code)
                ? "DEDUCTION"
                : "EMPLOYER_CONTRIB"
              : "DEDUCTION",
        amount: item.earnedAmount,
        calcType: item.calcType,
        taxable: item.taxableAmount > 0,
        showInPayslip: item.showInPayslip,
        source: item.isStatutory ? "STATUTORY" : "SALARY",
        statutoryType: item.statutoryType || undefined,
      }));

      const earningsDict: Record<string, number> = {};
      const deductionsDict: Record<string, number> = {};

      breakdown.items.forEach((item) => {
        if (item.type === "EARNING")
          earningsDict[item.code] = item.earnedAmount;
        else deductionsDict[item.code] = item.earnedAmount;
      });

      // One-time manual earnings (e.g. holiday work, extra hours) and deductions for this employee/month
      let customEarningsTotal = 0;
      let customDeductionsTotal = 0;

      if (dto.customComponents?.length) {
        dto.customComponents.forEach((cc) => {
          if (cc.employeeId && cc.employeeId !== emp.id) return;
          if (cc.code === "late_deduction")
            overriddenLateDed = cc.isDeleted ? 0 : cc.amount;
          else if (cc.code === "min_hours_deduction")
            overriddenMinHoursDed = cc.isDeleted ? 0 : cc.amount;
          else if (cc.code === "unapproved_leave_deduction")
            overriddenUnapprovedLeaveDed = cc.isDeleted ? 0 : cc.amount;
          else if (!cc.isDeleted && Number(cc.amount) > 0) {
            if (cc.type === "EARNING") {
              earningsDict[cc.code] = (earningsDict[cc.code] || 0) + cc.amount;
              customEarningsTotal += cc.amount;
            } else {
              deductionsDict[cc.code] =
                (deductionsDict[cc.code] || 0) + cc.amount;
              customDeductionsTotal += cc.amount;
            }
            componentsSnapshot.push({
              code: cc.code,
              name: cc.name,
              type: cc.type,
              amount: cc.amount,
              calcType: "FIXED",
              taxable: cc.taxable ?? cc.type === "EARNING",
              showInPayslip: true,
              source: "MANUAL",
              remarks: cc.remarks,
            });
          }
        });
      }

      const basicAmount = earningsDict["basic"] || earningsDict["BASIC"] || 0;
      let lateDeduction =
        dto.payrollMode === "FULL_MONTH"
          ? 0
          : this.calcLateDeduction(
              lateCount,
              basicAmount,
              latePolicy,
              workingDays,
            );
      if (overriddenLateDed !== null) lateDeduction = overriddenLateDed;
      if (exemptLateSet.has(emp.id)) lateDeduction = 0;

      let minHoursDeduction = 0;
      let minHoursShortfall = 0;
      let minHoursRequired = 0;

      if (minHoursPolicy?.enabled && dto.payrollMode !== "FULL_MONTH") {
        const requiredHoursPerMonth = minHoursPolicy.useShiftMinHours
          ? actualPresent * shiftMinHours
          : workingDays > 0
            ? (minHoursPolicy.fixedMonthlyHours ?? 0) *
              (actualPresent / workingDays)
            : 0;

        const totalMinutesRequired = requiredHoursPerMonth * 60;
        minHoursRequired = requiredHoursPerMonth;
        const graceMinutes = (minHoursPolicy.graceHours ?? 5) * 60;

        const minCalc = this.calcMinHoursDeduction(
          totalMinutesWorked,
          totalMinutesRequired,
          graceMinutes,
          breakdown.contractualGross || breakdown.grossEarnings,
          workingDays,
          shiftMinHours,
        );
        minHoursDeduction = minCalc.deduction;
        minHoursShortfall = minCalc.shortfallHours;
      }
      if (overriddenMinHoursDed !== null)
        minHoursDeduction = overriddenMinHoursDed;
      if (exemptMinHoursSet.has(emp.id)) minHoursDeduction = 0;

      let unapprovedLeaveDeduction = 0;
      if (dto.payrollMode !== "FULL_MONTH") {
        let extraPenalty = 0;
        if (
          unapprovedLeavePolicy?.enabled &&
          unapprovedLeavePolicy.multiplier > 1.0
        ) {
          const perDayGross =
            workingDays > 0 ? breakdown.contractualGross / workingDays : 0;
          extraPenalty =
            unapprovedLeaveDaysForPenalty *
            perDayGross *
            (unapprovedLeavePolicy.multiplier - 1.0);
        }
        unapprovedLeaveDeduction = extraPenalty;
      }
      if (overriddenUnapprovedLeaveDed !== null)
        unapprovedLeaveDeduction = overriddenUnapprovedLeaveDed;

      let overtimePayment = 0;
      const approvedOvertime = await this.prisma.overtimeRequest.findMany({
        where: {
          employeeId: emp.id,
          date: { gte: dbFrom, lte: dbTo },
          status: "APPROVED",
        },
      });
      const totalOvertimeHours = approvedOvertime.reduce(
        (sum, req) => sum + req.overtimeHours,
        0,
      );

      if (totalOvertimeHours > 0) {
        const baseAmount =
          breakdown.contractualGross || breakdown.grossEarnings;
        const hourlyRate =
          workingDays > 0 && shiftMinHours > 0
            ? baseAmount / workingDays / shiftMinHours
            : 0;
        overtimePayment = this.roundFinal(totalOvertimeHours * hourlyRate);
      }

      if (overtimePayment > 0) {
        earningsDict["overtime"] = overtimePayment;
        componentsSnapshot.push({
          code: "overtime",
          name: "Overtime Pay",
          type: "EARNING",
          amount: overtimePayment,
          calcType: "FORMULA",
          taxable: true,
          showInPayslip: true,
          source: "OVERTIME",
          hours: Math.round(totalOvertimeHours * 100) / 100,
        });
      }

      let expenseReimbursement = 0;
      const approvedExpenses = await this.prisma.expenseRequest.findMany({
        // Bug 7: also pick up claims already reimbursed in THIS month's run, so re-running
        // the month keeps the Expense Reimbursement line instead of silently dropping it.
        where: {
          employeeId: emp.id,
          OR: [
            { status: "APPROVED", payrollMonth: null, payrollYear: null },
            { status: "REIMBURSED", payrollMonth: month, payrollYear: year },
          ],
        },
      });
      const totalExpenses = approvedExpenses.reduce(
        (sum, req) => sum + Number(req.amount),
        0,
      );
      if (totalExpenses > 0) {
        expenseReimbursement = this.roundFinal(totalExpenses);
        earningsDict["expense_reimbursement"] = expenseReimbursement;
        componentsSnapshot.push({
          code: "expense_reimbursement",
          name: "Expense Reimbursement",
          type: "EARNING",
          amount: expenseReimbursement,
          calcType: "FIXED",
          taxable: false,
          showInPayslip: true,
          source: "EXPENSE",
        });
      }

      const totalEmpEarnings = this.roundFinal(
        breakdown.grossEarnings +
          overtimePayment +
          expenseReimbursement +
          customEarningsTotal,
      );
      const additionalDeductions =
        lateDeduction +
        minHoursDeduction +
        unapprovedLeaveDeduction +
        customDeductionsTotal;
      const finalTotalDeductions = this.roundFinal(
        breakdown.totalDeductions + additionalDeductions,
      );
      const finalNetPay = Math.max(
        0,
        this.roundFinal(totalEmpEarnings - finalTotalDeductions),
      );

      if (lateDeduction > 0) {
        componentsSnapshot.push({
          code: "late_deduction",
          name: "Late Deduction",
          type: "DEDUCTION",
          amount: lateDeduction,
          calcType: "FIXED",
          taxable: false,
          showInPayslip: true,
          source: "ATTENDANCE",
        });
      }
      if (minHoursDeduction > 0) {
        componentsSnapshot.push({
          code: "min_hours_deduction",
          name: "Min Hours Deduction",
          type: "DEDUCTION",
          amount: minHoursDeduction,
          calcType: "FIXED",
          taxable: false,
          showInPayslip: true,
          source: "ATTENDANCE",
        });
      }
      if (unapprovedLeaveDeduction > 0) {
        componentsSnapshot.push({
          code: "unapproved_leave_deduction",
          name: "Absent",
          type: "DEDUCTION",
          amount: unapprovedLeaveDeduction,
          calcType: "FIXED",
          taxable: false,
          showInPayslip: true,
          source: "LEAVE",
        });
      }

      totalGross += totalEmpEarnings;
      totalEarnings += totalEmpEarnings;
      totalDeductions += finalTotalDeductions;
      totalNetPay += finalNetPay;
      totalEmployeePf += breakdown.employeePf;
      totalEmployerPf += breakdown.employerPf;
      totalEmployeeEsi += breakdown.employeeEsi;
      totalEmployerEsi += breakdown.employerEsi;
      totalProfTax += breakdown.profTax;

      processed.push({
        id: emp.id,
        name: `${emp.firstName} ${emp.lastName}`,
        code: (emp as any).employeeCode,
        department: (emp as any).department?.name || null,
        grossEarnings: totalEmpEarnings,
        totalDeductions: finalTotalDeductions,
        customEarnings: this.roundFinal(customEarningsTotal),
        customDeductions: this.roundFinal(customDeductionsTotal),
        netPay: finalNetPay,
        lateCount,
        lateDeduction,
        minHoursDeduction,
        shortfallHours: minHoursShortfall,
      });

      if (dto.estimateOnly) continue;

      await this.prisma.$transaction(async (tx) => {
        const record = await tx.payrollRecord.upsert({
          where: { employeeId_year_month: { employeeId: emp.id, year, month } },
          update: {
            payrollRunId: payrollRun?.id || null,
            salaryRevisionId: revision.id,
            workingDays,
            presentDays,
            paidDays: presentDays,
            lopDays,
            basic: earningsDict["basic"] ?? earningsDict["BASIC"] ?? 0,
            hra: earningsDict["hra"] ?? earningsDict["HRA"] ?? 0,
            conveyance: earningsDict["conveyance"] ?? earningsDict["TA"] ?? 0,
            medicalAllow:
              earningsDict["medical"] ?? earningsDict["MEDICAL"] ?? 0,
            specialAllow:
              earningsDict["special"] ?? earningsDict["SPECIAL"] ?? 0,
            otherAllow: 0,
            grossEarnings: totalEmpEarnings,
            pfDeduction: breakdown.employeePf,
            esiDeduction: breakdown.employeeEsi,
            profTax: breakdown.profTax,
            tds: deductionsDict["tds"] || 0,
            lateDeduction,
            minHoursDeduction,
            unapprovedLeaveDeduction,
            otherDeductions: additionalDeductions,
            totalDeductions: finalTotalDeductions,
            employerCost: this.roundFinal(breakdown.employerCost),
            netPay: finalNetPay,
            totalMinutesWorked,
            minHoursRequired,
            lateCount,
            componentSnapshot: componentsSnapshot as any,
            calculationSnapshot: {
              salaryRevisionId: revision.id,
              payrollMode: dto.payrollMode,
              attendanceSource: dto.attendanceSource,
              workingDays,
              paidDays: presentDays,
              lopDays,
              calculatedAt: new Date().toISOString(),
              breakdown,
            } as any,
            status: "CALCULATED",
            processedAt: new Date(),
          },
          create: {
            payrollRunId: payrollRun?.id || null,
            salaryRevisionId: revision.id,
            employeeId: emp.id,
            orgId,
            month,
            year,
            workingDays,
            presentDays,
            paidDays: presentDays,
            lopDays,
            basic: earningsDict["basic"] ?? earningsDict["BASIC"] ?? 0,
            hra: earningsDict["hra"] ?? earningsDict["HRA"] ?? 0,
            conveyance: earningsDict["conveyance"] ?? earningsDict["TA"] ?? 0,
            medicalAllow:
              earningsDict["medical"] ?? earningsDict["MEDICAL"] ?? 0,
            specialAllow:
              earningsDict["special"] ?? earningsDict["SPECIAL"] ?? 0,
            otherAllow: 0,
            grossEarnings: totalEmpEarnings,
            pfDeduction: breakdown.employeePf,
            esiDeduction: breakdown.employeeEsi,
            profTax: breakdown.profTax,
            tds: deductionsDict["tds"] || 0,
            lateDeduction,
            minHoursDeduction,
            unapprovedLeaveDeduction,
            otherDeductions: additionalDeductions,
            totalDeductions: finalTotalDeductions,
            employerCost: this.roundFinal(breakdown.employerCost),
            netPay: finalNetPay,
            totalMinutesWorked,
            minHoursRequired,
            lateCount,
            componentSnapshot: componentsSnapshot as any,
            calculationSnapshot: {
              salaryRevisionId: revision.id,
              payrollMode: dto.payrollMode,
              attendanceSource: dto.attendanceSource,
              workingDays,
              paidDays: presentDays,
              lopDays,
              calculatedAt: new Date().toISOString(),
              breakdown,
            } as any,
            status: "CALCULATED",
            processedAt: new Date(),
          },
        });

        if (record?.id && componentsSnapshot.length) {
          await tx.payrollRecordItem.deleteMany({
            where: { payrollRecordId: record.id },
          });
          await tx.payrollRecordItem.createMany({
            data: componentsSnapshot.map((c, idx) => ({
              payrollRecordId: record.id,
              componentCode: c.code,
              componentName: c.name,
              componentType:
                c.type === "EARNING"
                  ? "EARNING"
                  : c.type === "EMPLOYER_CONTRIB"
                    ? "EMPLOYER_CONTRIBUTION"
                    : "EMPLOYEE_DEDUCTION",
              calculationType: (c as any).calcType || "FIXED",
              amount: c.amount,
              taxableAmount: c.taxable ? c.amount : 0,
              sortOrder: (idx + 1) * 10,
              source: (c.source as any) || "SALARY",
              statutoryType: (c.statutoryType as any) || null,
              remarks: (c as any).remarks || null,
              isSystemGenerated: c.source !== "MANUAL",
            })),
          });
        }
      });

      await this.prisma.overtimeRequest.updateMany({
        // Bug 7: only the APPROVED rows were paid, so only those get tagged.
        where: {
          employeeId: emp.id,
          date: { gte: dbFrom, lte: dbTo },
          status: "APPROVED",
        },
        data: { payrollMonth: month, payrollYear: year },
      });

      if (approvedExpenses.length > 0) {
        await this.prisma.expenseRequest.updateMany({
          where: { id: { in: approvedExpenses.map((e) => e.id) } },
          data: {
            payrollMonth: month,
            payrollYear: year,
            status: "REIMBURSED",
          },
        });
      }

      if (emp.userId) {
        await this.notifications
          .createNotification({
            orgId,
            recipientId: emp.userId,
            title: "Payslip Generated",
            message: `Your payslip for ${new Date(year, month - 1).toLocaleString("default", { month: "long" })} ${year} is ready.`,
            type: "PAYSLIP_GENERATED",
            link: "/payroll/my",
          })
          .catch((e) => console.error("Notification error", e));
      }
    }

    if (payrollRun) {
      await this.prisma.payrollRun.update({
        where: { id: payrollRun.id },
        data: {
          employeeCount: processed.length,
          totalGross: this.roundFinal(totalGross),
          totalDeductions: this.roundFinal(totalDeductions),
          totalEmployerCost: this.roundFinal(
            totalEmployerPf + totalEmployerEsi,
          ),
          totalNetPay: this.roundFinal(totalNetPay),
        },
      });
    }

    return {
      success: true,
      message: dto.estimateOnly
        ? "Payroll V2 estimate calculated successfully"
        : `Payroll V2 processed: ${processed.length} employees, ${skipped.length} skipped`,
      month,
      year,
      payrollRunId: payrollRun?.id || null,
      processedCount: processed.length,
      skippedCount: skipped.length,
      totals: {
        totalGross: this.roundFinal(totalGross),
        totalEarnings: this.roundFinal(totalEarnings),
        totalDeductions: this.roundFinal(totalDeductions),
        totalNetPay: this.roundFinal(totalNetPay),
        totalEmployeePf: this.roundFinal(totalEmployeePf),
        totalEmployerPf: this.roundFinal(totalEmployerPf),
        totalEmployeeEsi: this.roundFinal(totalEmployeeEsi),
        totalEmployerEsi: this.roundFinal(totalEmployerEsi),
        totalProfTax: this.roundFinal(totalProfTax),
      },
      results: processed,
      skippedList: skipped,
      estimateOnly: dto.estimateOnly || false,
    };
  }

  async markPaidPayrollRun(orgId: string, runId: string, paidBy: string) {
    // Bug 8: scope to the caller's org and refuse runs that cannot be paid.
    const existing = await this.prisma.payrollRun.findFirst({
      where: { id: runId, orgId },
    });
    if (!existing) throw new NotFoundException("Payroll run not found");
    if (existing.status === "PAID")
      throw new BadRequestException("Payroll run is already marked as paid");
    if (
      !["CALCULATED", "UNDER_REVIEW", "APPROVED", "PROCESSED"].includes(
        existing.status,
      )
    ) {
      throw new BadRequestException(
        `Payroll run in status ${existing.status} cannot be marked as paid`,
      );
    }
    const [run] = await this.prisma.$transaction([
      this.prisma.payrollRun.update({
        where: { id: runId },
        data: { status: "PAID", paidAt: new Date() },
      }),
      this.prisma.payrollRecord.updateMany({
        where: { payrollRunId: runId },
        data: { status: "PAID" },
      }),
    ]);
    return { success: true, run };
  }

  async getPayrollRuns(orgId: string, year?: number) {
    return this.prisma.payrollRun.findMany({
      where: { orgId, ...(year && { year: Number(year) }) },
      orderBy: [{ year: "desc" }, { month: "desc" }],
      include: { _count: { select: { records: true } } },
    });
  }

  async getPayrollRunById(orgId: string, runId: string) {
    return this.prisma.payrollRun.findFirst({
      where: { id: runId, orgId },
      include: {
        records: {
          include: {
            employee: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                employeeCode: true,
              },
            },
            items: true,
          },
        },
      },
    });
  }
}
