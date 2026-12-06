import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import {
  SalaryComponentType,
  ComponentCalcType,
  ComponentFrequency,
  RevisionStatus,
  StatutoryType,
} from "@prisma/client";

@Injectable()
export class SalaryMigrationService {
  private readonly logger = new Logger(SalaryMigrationService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Seed standard salary components for an organization if not already created
   */
  async seedMasterComponentsForOrg(orgId: string) {
    const defaultComponents = [
      {
        code: "basic",
        name: "Basic Salary",
        description: "Basic component, taxable, standard base for PF/ESI",
        type: SalaryComponentType.EARNING,
        calcType: ComponentCalcType.PERCENT_OF_GROSS,
        defaultFormulaValue: 57, // 57% of GROSS
        roundTo: 0,
        frequency: ComponentFrequency.MONTHLY,
        taxable: true,
        includeInPFWage: true,
        includeInESIWage: true,
        mandatory: true,
        sortOrder: 10,
      },
      {
        code: "hra",
        name: "House Rent Allowance",
        description: "HRA component, usually 50% or 40% of Basic",
        type: SalaryComponentType.EARNING,
        calcType: ComponentCalcType.PERCENT_OF_BASIC,
        defaultFormulaValue: 40, // 40% of Basic
        roundTo: 0,
        frequency: ComponentFrequency.MONTHLY,
        taxable: true,
        includeInPFWage: false,
        includeInESIWage: true,
        mandatory: true,
        sortOrder: 20,
      },
      {
        code: "ta",
        name: "Travel Allowance",
        description:
          "Balancing component: in-hand pay minus Basic and HRA (conveyance / CA)",
        type: SalaryComponentType.EARNING,
        calcType: ComponentCalcType.REMAINDER,
        frequency: ComponentFrequency.MONTHLY,
        taxable: true,
        includeInPFWage: false,
        includeInESIWage: true,
        mandatory: false,
        sortOrder: 30,
      },
      {
        code: "special",
        name: "Special Allowance",
        description:
          "Balancing component in salary structure (use instead of Travel Allowance if preferred)",
        type: SalaryComponentType.EARNING,
        calcType: ComponentCalcType.REMAINDER,
        frequency: ComponentFrequency.MONTHLY,
        taxable: true,
        includeInPFWage: false,
        includeInESIWage: true,
        mandatory: false,
        sortOrder: 40,
      },
      {
        code: "pf_employee",
        name: "Employee Provident Fund",
        description: "Statutory PF contribution (12% of Basic up to cap)",
        type: SalaryComponentType.EMPLOYEE_DEDUCTION,
        calcType: ComponentCalcType.STATUTORY,
        statutoryType: StatutoryType.PF,
        frequency: ComponentFrequency.MONTHLY,
        taxable: false,
        mandatory: false,
        sortOrder: 50,
      },
      {
        code: "esi_employee",
        name: "Employee ESI",
        description: "Statutory ESI contribution (0.75% of Gross)",
        type: SalaryComponentType.EMPLOYEE_DEDUCTION,
        calcType: ComponentCalcType.STATUTORY,
        statutoryType: StatutoryType.ESI,
        frequency: ComponentFrequency.MONTHLY,
        taxable: false,
        sortOrder: 91,
      },
      {
        code: "prof_tax",
        name: "Professional Tax",
        description: "State professional tax deduction",
        type: SalaryComponentType.EMPLOYEE_DEDUCTION,
        calcType: ComponentCalcType.STATUTORY,
        statutoryType: StatutoryType.PROFESSIONAL_TAX,
        frequency: ComponentFrequency.MONTHLY,
        taxable: false,
        sortOrder: 92,
      },
      {
        code: "misc",
        name: "Miscellaneous Expense",
        description: "Company CTC expense deducted before Gross Pay",
        type: SalaryComponentType.CTC_DEDUCTION,
        calcType: ComponentCalcType.FIXED,
        defaultFormulaValue: 2500,
        frequency: ComponentFrequency.MONTHLY,
        taxable: false,
        sortOrder: 110,
      },
    ];

    const createdList = [];
    for (const comp of defaultComponents) {
      const existing = await this.prisma.salaryComponentMaster.findUnique({
        where: { orgId_code: { orgId, code: comp.code } },
      });

      if (!existing) {
        const created = await this.prisma.salaryComponentMaster.create({
          data: {
            orgId,
            code: comp.code,
            name: comp.name,
            description: comp.description,
            type: comp.type,
            calcType: comp.calcType,
            defaultFormulaValue: comp.defaultFormulaValue ?? 0,
            formula:
              'formula' in comp && typeof comp.formula === 'string'
                ? comp.formula
                : undefined,
            frequency: comp.frequency,
            taxable: comp.taxable ?? true,
            includeInPFWage: comp.includeInPFWage ?? false,
            includeInESIWage: comp.includeInESIWage ?? false,
            mandatory: comp.mandatory ?? false,
            showInPayslip: true,
            statutoryType: (comp as any).statutoryType ?? null,
            roundTo: (comp as any).roundTo ?? null,
            sortOrder: comp.sortOrder ?? 0,
          },
        });
        createdList.push(created);
      } else {
        if ((comp as any).statutoryType && !existing.statutoryType) {
          const updated = await this.prisma.salaryComponentMaster.update({
            where: { id: existing.id },
            data: { statutoryType: (comp as any).statutoryType },
          });
          createdList.push(updated);
        } else {
          createdList.push(existing);
        }
      }
    }

    return createdList;
  }

  /**
   * Migrate legacy SalaryStructure records to SalaryRevisionV2 and EmployeeSalaryAssignment
   */
  async migrateLegacySalaryStructures(orgId: string) {
    this.logger.log(
      `Starting migration of legacy salary structures for org: ${orgId}`,
    );

    // Ensure master components exist
    const masterComps = await this.seedMasterComponentsForOrg(orgId);
    const compMap = new Map(masterComps.map((c) => [c.code, c]));

    // Find all legacy salary structures
    const legacyStructures = await this.prisma.salaryStructure.findMany({
      where: { employee: { orgId } },
      include: { employee: { include: { pfSettings: true } } },
    });

    let count = 0;
    for (const legacy of legacyStructures) {
      // Check if assignment already exists
      const existingAssignment =
        await this.prisma.employeeSalaryAssignment.findUnique({
          where: { employeeId: legacy.employeeId },
        });

      if (existingAssignment && existingAssignment.currentRevisionId) {
        continue; // Already migrated
      }

      const annualCtc =
        Number(legacy.ctcAnnual) || Number(legacy.grossSalary) * 12 || 0;
      const effectiveFrom =
        legacy.effectiveFrom || legacy.createdAt || new Date();

      // Build revision items from componentSnapshot or legacy columns
      const itemsToCreate: Array<{
        componentMasterId?: string;
        code: string;
        name: string;
        type: SalaryComponentType;
        calcType: ComponentCalcType;
        monthlyAmount: number;
        annualAmount: number;
        taxable: boolean;
        includeInPFWage: boolean;
        includeInESIWage: boolean;
        sortOrder: number;
      }> = [];

      const snapshot = legacy.componentSnapshot as any;
      if (
        snapshot?.items &&
        Array.isArray(snapshot.items) &&
        snapshot.items.length > 0
      ) {
        snapshot.items.forEach((item: any, idx: number) => {
          const isEarning = (item.type || "").toUpperCase() === "EARNING";
          const master = compMap.get(item.code);
          const monthlyAmount = Number(
            item.fullMonthlyAmount || item.monthlyAmount || 0,
          );
          itemsToCreate.push({
            componentMasterId: master?.id || item.componentId,
            code: item.code || `comp_${idx}`,
            name: item.name || "Salary Component",
            type: isEarning
              ? SalaryComponentType.EARNING
              : SalaryComponentType.EMPLOYEE_DEDUCTION,
            calcType: item.calcType || ComponentCalcType.FIXED,
            monthlyAmount,
            annualAmount: monthlyAmount * 12,
            taxable:
              item.taxableAmount !== undefined ? item.taxableAmount > 0 : true,
            includeInPFWage: Boolean(item.includeInPFWage),
            includeInESIWage: Boolean(item.includeInESIWage),
            sortOrder: item.sortOrder || (idx + 1) * 10,
          });
        });
      } else {
        const legacyEarnings = [
          {
            code: "basic",
            name: "Basic Salary",
            val: Number(legacy.basic) || 0,
            order: 10,
            pfWage: true,
            esiWage: true,
          },
          {
            code: "hra",
            name: "House Rent Allowance",
            val: Number(legacy.hra) || 0,
            order: 20,
            pfWage: false,
            esiWage: true,
          },
          {
            code: "special",
            name: "Special Allowance",
            val: Number(legacy.specialAllow) || 0,
            order: 50,
            pfWage: false,
            esiWage: true,
          },
        ];

        for (const earn of legacyEarnings) {
          if (earn.val > 0 || earn.code === "basic") {
            const master = compMap.get(earn.code);
            itemsToCreate.push({
              componentMasterId: master?.id,
              code: earn.code,
              name: earn.name,
              type: SalaryComponentType.EARNING,
              calcType: master?.calcType ?? ComponentCalcType.FIXED,
              monthlyAmount: earn.val,
              annualAmount: earn.val * 12,
              taxable: true,
              includeInPFWage: earn.pfWage,
              includeInESIWage: earn.esiWage,
              sortOrder: earn.order,
            });
          }
        }
      }

      // Legacy Deductions
      const legacyDeductions = [
        {
          code: "pf_employee",
          name: "Employee PF",
          val: Number(legacy.pfEmployee) || 0,
          order: 90,
        },
        {
          code: "esi_employee",
          name: "Employee ESI",
          val: Number(legacy.esiEmployee) || 0,
          order: 91,
        },
        {
          code: "prof_tax",
          name: "Professional Tax",
          val: Number(legacy.profTax) || 0,
          order: 92,
        },
      ];

      for (const ded of legacyDeductions) {
        if (ded.val > 0) {
          const master = compMap.get(ded.code);
          itemsToCreate.push({
            componentMasterId: master?.id,
            code: ded.code,
            name: ded.name,
            type: SalaryComponentType.EMPLOYEE_DEDUCTION,
            calcType: ComponentCalcType.STATUTORY,
            monthlyAmount: ded.val,
            annualAmount: ded.val * 12,
            taxable: false,
            includeInPFWage: false,
            includeInESIWage: false,
            sortOrder: ded.order,
          });
        }
      }

      const pfOptIn = legacy.employee?.pfSettings?.pfOptIn ?? true;
      const vpfAmount = legacy.employee?.pfSettings?.vpfAmount ?? 0;

      // Create Revision & Assignment in transaction
      await this.prisma.$transaction(async (tx) => {
        const legacyAny = legacy as any;

        const assignment = await tx.employeeSalaryAssignment.upsert({
          where: { employeeId: legacy.employeeId },
          create: {
            employeeId: legacy.employeeId,
            paymentMode: legacyAny.paymentMode || "BANK_TRANSFER",
            bankName: legacyAny.bankName,
            accountNo: legacyAny.accountNo,
            ifscCode: legacyAny.ifscCode,
            panNumber: legacyAny.panNumber,
            pfNumber: legacyAny.pfNumber,
            uanNumber: legacyAny.uanNumber,
            esiNumber: legacyAny.esiNumber,
          },
          update: {},
        });

        const revision = await tx.salaryRevisionV2.create({
          data: {
            assignmentId: assignment.id,
            employeeId: legacy.employeeId,
            versionNumber: 1,
            effectiveFrom,
            annualCtc,
            monthlyCtc: annualCtc / 12,
            pfOptIn,
            vpfAmount,
            reason: "Migrated from legacy SalaryStructure",
            status: RevisionStatus.APPROVED,
            approvedAt: new Date(),
            items: {
              create: itemsToCreate.map((item) => ({
                componentMasterId: item.componentMasterId,
                code: item.code,
                name: item.name,
                type: item.type,
                calcType: item.calcType,
                monthlyAmount: item.monthlyAmount,
                annualAmount: item.annualAmount,
                taxable: item.taxable,
                includeInPFWage: item.includeInPFWage,
                includeInESIWage: item.includeInESIWage,
                sortOrder: item.sortOrder,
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
      });

      count++;
    }

    // await this.cleanupErroneousConveyance(orgId);

    this.logger.log(
      `Successfully migrated ${count} legacy salary structures for org: ${orgId}`,
    );
    return { migratedCount: count };
  }

  async cleanupErroneousConveyance(orgId: string) {
    try {
      const badItems = await this.prisma.salaryRevisionItem.findMany({
        where: {
          code: "conveyance",
          monthlyAmount: 130,
          revision: {
            reason: "Migrated from legacy SalaryStructure",
            employee: { orgId },
          },
        },
        select: { id: true },
      });

      if (badItems.length > 0) {
        await this.prisma.salaryRevisionItem.deleteMany({
          where: { id: { in: badItems.map((i) => i.id) } },
        });
        this.logger.log(
          `Cleaned up ${badItems.length} erroneous conveyance items from legacy revisions.`,
        );
      }
    } catch (err: any) {
      this.logger.warn(
        `Failed to clean up erroneous conveyance items: ${err?.message}`,
      );
    }
  }
}
