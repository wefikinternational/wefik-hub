import { Injectable, BadRequestException } from "@nestjs/common";
import { ComponentCalcType, SalaryComponentType } from "@prisma/client";
import {
  StatutoryConfig,
  mergeStatutoryConfig,
  resolvePfCeiling,
  calcProfTaxFromSlabs,
} from "./statutory.config";

export type StatRole = "PF_EE" | "PF_ER" | "ESI_EE" | "ESI_ER" | "PT";

export interface CalculationComponentItem {
  componentId?: string;
  code: string;
  name: string;
  type: SalaryComponentType;
  calcType: ComponentCalcType;
  value: number;
  basisComponentId?: string;
  formula?: string;
  minValue?: number;
  maxValue?: number;
  sortOrder?: number;
  taxable?: boolean;
  includeInPFWage?: boolean;
  includeInESIWage?: boolean;
  mandatory?: boolean;
  showInPayslip?: boolean;
  statutoryType?: string;
  /** Decimal places to round this item to (default 2). Basic/HRA use 0. */
  roundTo?: number;
}

export interface EngineTemplateConfig {
  pfEnabled?: boolean;
  esiEnabled?: boolean;
  profTaxEnabled?: boolean;
  /** Org statutory overrides (merged over defaults) */
  statutory?: Partial<StatutoryConfig>;
  /** Payroll month used to resolve the PF ceiling (defaults to current month) */
  period?: { year: number; month: number };
  /** Statutory wage ratio = wageDays / daysInMonth (defaults to lopRatio) */
  wageDaysRatio?: number;
  /**
   * CTC  : annualCtc is the total company cost; gross is solved so that
   *        gross + company statutory cost (PT, PF admin, ...) + CTC deductions (misc) = CTC.
   * FIXED: (default) use items as given; annualCtc / 12 is the pool (legacy / payroll-run behaviour).
   */
  inputMode?: "CTC" | "FIXED";
  /** CTC mode: also search paise so the CTC is matched exactly (gross may then carry paise). Default: whole-rupee gross. */
  exactCtc?: boolean;
}

export interface CalculatedComponentResult {
  componentId?: string;
  code: string;
  name: string;
  type: SalaryComponentType;
  calcType: ComponentCalcType;
  fullMonthlyAmount: number;
  earnedAmount: number;
  taxableAmount: number;
  includeInPFWage: boolean;
  includeInESIWage: boolean;
  showInPayslip: boolean;
  statutoryType?: string;
  isStatutory?: boolean;
  sortOrder: number;
}

export interface EngineSalaryBreakdown {
  annualCtc: number;
  monthlyCtc: number;
  grossEarnings: number;
  contractualGross: number;
  totalDeductions: number;
  netPay: number;
  employeePf: number;
  employerPf: number;
  pfAdminCharge: number;
  employeeEsi: number;
  employerEsi: number;
  profTax: number;
  miscCtc: number;
  pfWage: number;
  pfCeiling: number;
  esiWage: number;
  esiEligible: boolean;
  /** Company cost on top of gross: PF admin + PT (+ employer PF/ESI when not carved out of gross) */
  employerCost: number;
  finalCtc: number;
  /** inputMode CTC: the gross the engine solved for, and any unreachable remainder (slab steps/paise) */
  solvedGross?: number;
  ctcGap?: number;
  items: CalculatedComponentResult[];
}

@Injectable()
export class SalaryEngineService {
  /** Helper to round to 2 decimal places */
  r2(n: number): number {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  /** Professional tax from configurable slabs (defaults: West Bengal) */
  calcProfTax(monthlyGross: number, cfg?: Partial<StatutoryConfig>): number {
    return calcProfTaxFromSlabs(
      mergeStatutoryConfig(cfg).ptSlabs,
      monthlyGross,
    );
  }

  /** Round to the item's own precision (default 2 dp) */
  private rItem(n: number, item: { roundTo?: number }): number {
    const d =
      item.roundTo === undefined || item.roundTo === null ? 2 : item.roundTo;
    const f = Math.pow(10, d);
    return Math.round((Number(n) || 0) * f) / f;
  }

  /** Classify statutory components by explicit statutoryType / exact legacy code, never substrings */
  statRole(i: {
    statutoryType?: string;
    code?: string;
    type?: SalaryComponentType | string;
  }): StatRole | null {
    const st = (i.statutoryType || "").toUpperCase();
    const cd = (i.code || "").toLowerCase();
    const employer =
      i.type === "EMPLOYER_CONTRIBUTION" || i.type === "CTC_DEDUCTION";
    if (
      st === "PF" ||
      ["pf_employee", "pf_employer", "epf", "pf"].includes(cd)
    ) {
      return employer || cd === "pf_employer" ? "PF_ER" : "PF_EE";
    }
    if (
      st === "ESI" ||
      ["esi_employee", "esi_employer", "esi", "esic"].includes(cd)
    ) {
      return employer || cd === "esi_employer" ? "ESI_ER" : "ESI_EE";
    }
    if (
      st === "PROFESSIONAL_TAX" ||
      st === "PROF_TAX" ||
      ["prof_tax", "pt", "professional_tax"].includes(cd)
    )
      return "PT";
    return null;
  }

  /** Safe formula evaluator for expressions like "basic * 0.4", "basic + hra" */
  evaluateFormula(formula: string, scope: Record<string, number>): number {
    if (!formula || !formula.trim()) return 0;

    let sanitized = formula.trim();
    // Build case-insensitive replacement scope map
    const ciScope: Record<string, number> = {};
    for (const [k, v] of Object.entries(scope)) {
      ciScope[k] = v;
      ciScope[k.toLowerCase()] = v;
      ciScope[k.toUpperCase()] = v;
    }

    // Replace scope keys (sorted by length descending to avoid partial replacement)
    const sortedKeys = Object.keys(ciScope).sort((a, b) => b.length - a.length);

    for (const key of sortedKeys) {
      const regex = new RegExp(`\\b${key}\\b`, "gi");
      sanitized = sanitized.replace(regex, String(ciScope[key] || 0));
    }

    // Only allow digits, decimals, operators, parentheses, spaces
    if (!/^[0-9+\-*/().\s]+$/.test(sanitized)) {
      return 0;
    }

    try {
      // Evaluate basic arithmetic expression using Function constructor safely
      const result = new Function(`"use strict"; return (${sanitized});`)();
      return isNaN(result) || !isFinite(result) ? 0 : this.r2(result);
    } catch {
      return 0;
    }
  }

  private setAmountInScope(
    fullAmounts: Record<string, number>,
    earnedAmounts: Record<string, number>,
    item: CalculationComponentItem,
    fullVal: number,
    earnedVal: number,
  ) {
    fullAmounts[item.code] = fullVal;
    fullAmounts[item.code.toLowerCase()] = fullVal;
    fullAmounts[item.code.toUpperCase()] = fullVal;
    if (item.componentId) fullAmounts[item.componentId] = fullVal;

    earnedAmounts[item.code] = earnedVal;
    earnedAmounts[item.code.toLowerCase()] = earnedVal;
    earnedAmounts[item.code.toUpperCase()] = earnedVal;
    if (item.componentId) earnedAmounts[item.componentId] = earnedVal;
  }

  /**
   * Main calculation entry point.
   * With config.inputMode === 'CTC' the gross is solved from the CTC (see solveFromCtc);
   * otherwise the items are computed as given.
   */
  calculateSalary(
    annualCtc: number,
    items: CalculationComponentItem[],
    config: EngineTemplateConfig = {},
    lopRatio = 1.0,
    vpfAmount = 0,
  ): EngineSalaryBreakdown {
    if (config.inputMode === "CTC")
      return this.solveFromCtc(annualCtc, items, config, lopRatio, vpfAmount);
    return this.computeSalary(annualCtc, items, config, lopRatio, vpfAmount);
  }

  /**
   * Find the gross G (in-hand pool) such that the total company cost equals the target CTC:
   *   CTC = G + CTC deductions (misc) + employer cost (PT, PF admin and, when shares are not
   *         carved out of gross, PF/ESI shares).
   * Searches whole rupees (bisection + local scan); with config.exactCtc it then refines in paise.
   * When the exact CTC is unreachable (PT slab steps, PF paise) the largest gross not exceeding it
   * is used and the difference is reported as ctcGap.
   */
  private solveFromCtc(
    annualCtc: number,
    items: CalculationComponentItem[],
    config: EngineTemplateConfig,
    lopRatio: number,
    vpfAmount: number,
  ): EngineSalaryBreakdown {
    const target = this.r2(annualCtc / 12);
    const isStat = (i: CalculationComponentItem) => this.statRole(i) !== null;

    // CTC deductions (e.g. Misc. company expense) become fixed amounts for the search
    const mapped: CalculationComponentItem[] = items.map((i) =>
      i.type === "CTC_DEDUCTION" &&
      !isStat(i) &&
      i.calcType === "PERCENT_OF_CTC"
        ? {
            ...i,
            calcType: "FIXED" as ComponentCalcType,
            value: this.r2((target * i.value) / 100),
          }
        : i,
    );
    const misc = mapped
      .filter(
        (i) =>
          i.type === "CTC_DEDUCTION" && !isStat(i) && i.calcType === "FIXED",
      )
      .reduce((sum, i) => sum + (Number(i.value) || 0), 0);

    const searchCfg: EngineTemplateConfig = {
      ...config,
      inputMode: "FIXED",
      wageDaysRatio: 1,
    };
    const costAt = (g: number) =>
      this.computeSalary((g + misc) * 12, mapped, searchCfg, 1, 0).finalCtc;
    const EPS = 0.005;

    // largest whole-rupee gross with cost <= target
    let lo = 0;
    let hi = Math.max(0, Math.floor(target - misc));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (costAt(mid) <= target + EPS) lo = mid;
      else hi = mid - 1;
    }
    let best = lo;
    // tolerate tiny non-monotonic steps from rounding
    for (let g = lo + 1; g <= lo + 5; g++)
      if (costAt(g) <= target + EPS) best = g;

    // paise refinement: look for an exact match inside [best, best + 1)
    let solved = best;
    let bestCost = costAt(best);
    if (config.exactCtc && Math.abs(bestCost - target) >= EPS) {
      for (let p = 1; p < 100; p++) {
        const g = best + p / 100;
        const c = costAt(g);
        if (c <= target + EPS && c > bestCost) {
          solved = g;
          bestCost = c;
          if (Math.abs(c - target) < EPS) break;
        }
      }
    }

    const result = this.computeSalary(
      (solved + misc) * 12,
      mapped,
      { ...config, inputMode: "FIXED" },
      lopRatio,
      vpfAmount,
    );
    return {
      ...result,
      annualCtc,
      monthlyCtc: target,
      solvedGross: result.contractualGross,
      ctcGap: this.r2(target - bestCost),
    };
  }

  private computeSalary(
    annualCtc: number,
    items: CalculationComponentItem[],
    config: EngineTemplateConfig = {},
    lopRatio = 1.0,
    vpfAmount = 0,
  ): EngineSalaryBreakdown {
    const monthlyCtc = this.r2(annualCtc / 12);
    const earnedCtc = this.r2(monthlyCtc * lopRatio);

    const sortedItems = [...items].sort(
      (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0),
    );

    const stat = mergeStatutoryConfig(config.statutory);
    const now = new Date();
    const period = config.period || {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    };
    const wageRatio = Math.max(
      0,
      Math.min(1, config.wageDaysRatio ?? lopRatio),
    );
    const isStatItem = (i: CalculationComponentItem) =>
      this.statRole(i) !== null;

    const fullAmounts: Record<string, number> = {
      monthlyCtc,
      monthlyctc: monthlyCtc,
      ctc: monthlyCtc,
      annualCtc,
      annualctc: annualCtc,
    };
    const earnedAmounts: Record<string, number> = {
      monthlyCtc: earnedCtc,
      monthlyctc: earnedCtc,
      ctc: earnedCtc,
    };
    const calculatedItems: CalculatedComponentResult[] = [];

    // ── 1. Calculate Earnings & CTC Deductions (Multi-Pass Order) ────────────
    const earnings = sortedItems.filter((i) => i.type === "EARNING");
    const ctcDeductionItems = sortedItems.filter(
      (i) =>
        (i.type === "CTC_DEDUCTION" || i.type === "EMPLOYER_CONTRIBUTION") &&
        !isStatItem(i),
    );

    // Pass 1: FIXED, PERCENT_OF_CTC & STATUTORY across all items
    for (const item of sortedItems.filter(
      (i) =>
        !isStatItem(i) &&
        (i.calcType === "FIXED" || i.calcType === "PERCENT_OF_CTC"),
    )) {
      let fullVal = 0;
      if (item.calcType === "FIXED") {
        fullVal = item.value;
      } else if (item.calcType === "PERCENT_OF_CTC") {
        fullVal = this.r2((monthlyCtc * item.value) / 100);
      }

      if (item.minValue !== undefined && fullVal < item.minValue)
        fullVal = item.minValue;
      if (item.maxValue !== undefined && fullVal > item.maxValue)
        fullVal = item.maxValue;
      fullVal = this.rItem(fullVal, item);

      const earnedVal = this.rItem(fullVal * lopRatio, item);
      this.setAmountInScope(
        fullAmounts,
        earnedAmounts,
        item,
        fullVal,
        earnedVal,
      );
    }

    // Determine total CTC Deductions (Non-Gross Company Expenses)
    const ctcDeductionTotalFull = sortedItems
      .filter((i) => i.type === "CTC_DEDUCTION" && !isStatItem(i))
      .reduce((sum, i) => sum + (fullAmounts[i.code] || i.value || 0), 0);

    const ctcDeductionTotalEarned = this.r2(ctcDeductionTotalFull * lopRatio);

    // Calculate Target Gross for top-down PERCENT_OF_GROSS evaluation (Gross = Monthly CTC - CTC_DEDUCTIONS)
    const targetGrossFull = Math.max(0, monthlyCtc - ctcDeductionTotalFull);
    const targetGrossEarned = Math.max(0, earnedCtc - ctcDeductionTotalEarned);

    // Populate gross key in formula scope
    fullAmounts["gross"] = targetGrossFull;
    earnedAmounts["gross"] = targetGrossEarned;

    // Pass 2: PERCENT_OF_GROSS
    for (const item of earnings.filter(
      (i) => i.calcType === "PERCENT_OF_GROSS",
    )) {
      const grossBasisFull = targetGrossFull > 0 ? targetGrossFull : monthlyCtc;
      const grossBasisEarned =
        targetGrossEarned > 0 ? targetGrossEarned : earnedCtc;

      const fullVal = this.rItem((grossBasisFull * item.value) / 100, item);
      const earnedVal = this.rItem((grossBasisEarned * item.value) / 100, item);

      this.setAmountInScope(
        fullAmounts,
        earnedAmounts,
        item,
        fullVal,
        earnedVal,
      );
    }

    // Pass 3: PERCENT_OF_BASIC
    const basicComponent = earnings.find((i) => {
      const cd = (i.code || "").toLowerCase();
      const nm = (i.name || "").toLowerCase();
      return cd === "basic" || cd.includes("basic") || nm.includes("basic");
    });

    for (const item of earnings.filter(
      (i) => i.calcType === "PERCENT_OF_BASIC",
    )) {
      let basicFull = 0;
      let basicEarned = 0;

      if (item.basisComponentId) {
        basicFull = fullAmounts[item.basisComponentId] || 0;
        basicEarned = earnedAmounts[item.basisComponentId] || 0;
      }

      if (basicFull === 0 && basicComponent) {
        basicFull =
          fullAmounts[basicComponent.code] ||
          fullAmounts[basicComponent.code.toLowerCase()] ||
          0;
        basicEarned =
          earnedAmounts[basicComponent.code] ||
          earnedAmounts[basicComponent.code.toLowerCase()] ||
          0;
      }

      if (basicFull === 0) {
        basicFull = fullAmounts["basic"] || fullAmounts["BASIC"] || 0;
        basicEarned = earnedAmounts["basic"] || earnedAmounts["BASIC"] || 0;
      }

      const fullVal = this.rItem((basicFull * item.value) / 100, item);
      const earnedVal = this.rItem((basicEarned * item.value) / 100, item);

      this.setAmountInScope(
        fullAmounts,
        earnedAmounts,
        item,
        fullVal,
        earnedVal,
      );
    }

    // Pass 4: FORMULA
    for (const item of earnings.filter((i) => i.calcType === "FORMULA")) {
      let fullVal = 0;
      if (item.formula) {
        fullVal = this.evaluateFormula(item.formula, fullAmounts);
      } else if (item.value) {
        fullVal = item.value;
      }

      if (item.minValue !== undefined && fullVal < item.minValue)
        fullVal = item.minValue;
      if (item.maxValue !== undefined && fullVal > item.maxValue)
        fullVal = item.maxValue;

      fullVal = this.rItem(fullVal, item);
      const earnedVal = this.rItem(fullVal * lopRatio, item);
      this.setAmountInScope(
        fullAmounts,
        earnedAmounts,
        item,
        fullVal,
        earnedVal,
      );
    }

    // Pass 5: Remainder Balancing Component (Special Allowance / Remainder)
    const explicitRemainders = earnings.filter(
      (i) => i.calcType === "REMAINDER",
    );
    const unallocatedEarnings = explicitRemainders.length
      ? explicitRemainders
      : earnings.filter(
          (i) => !fullAmounts[i.code] && !fullAmounts[i.code.toLowerCase()],
        );
    if (unallocatedEarnings.length > 0) {
      const currentFullSum = earnings.reduce(
        (sum, i) => sum + (fullAmounts[i.code] || 0),
        0,
      );
      const currentEarnedSum = earnings.reduce(
        (sum, i) => sum + (earnedAmounts[i.code] || 0),
        0,
      );

      const remainingFull = this.r2(
        Math.max(0, targetGrossFull - currentFullSum),
      );
      const remainingEarned = this.r2(
        Math.max(0, targetGrossEarned - currentEarnedSum),
      );

      const primaryRemainder =
        unallocatedEarnings.find((i) => {
          const cd = i.code.toLowerCase();
          const nm = i.name.toLowerCase();
          return (
            cd.includes("special") ||
            cd.includes("remainder") ||
            nm.includes("special") ||
            nm.includes("remainder")
          );
        }) || unallocatedEarnings[0];

      if (primaryRemainder) {
        this.setAmountInScope(
          fullAmounts,
          earnedAmounts,
          primaryRemainder,
          remainingFull,
          remainingEarned,
        );
      }
    }

    // Compute final gross earnings
    const grossEarnings = this.r2(
      earnings.reduce((sum, i) => sum + (earnedAmounts[i.code] || 0), 0),
    );
    const contractualGross = this.r2(
      earnings.reduce((sum, i) => sum + (fullAmounts[i.code] || 0), 0),
    );

    // Push earning items to result
    for (const item of earnings) {
      const fullAmt = fullAmounts[item.code] || 0;
      const earnedAmt = earnedAmounts[item.code] || 0;
      calculatedItems.push({
        componentId: item.componentId,
        code: item.code,
        name: item.name,
        type: "EARNING",
        calcType: item.calcType,
        fullMonthlyAmount: fullAmt,
        earnedAmount: earnedAmt,
        taxableAmount: item.taxable !== false ? earnedAmt : 0,
        includeInPFWage: !!item.includeInPFWage,
        includeInESIWage: !!item.includeInESIWage,
        showInPayslip: item.showInPayslip !== false,
        sortOrder: item.sortOrder || 0,
      });
    }

    // ── 2. Statutory calculations (PF, ESI, Professional Tax) ─────────────────
    // Enablement comes from template/employee flags (config), falling back to the
    // presence of an explicit statutory component. Never from name sniffing.
    const roleItems = (r: StatRole) =>
      sortedItems.filter((i) => this.statRole(i) === r);
    const hasRole = (...rs: StatRole[]) =>
      rs.some((r) => roleItems(r).length > 0);
    const pfEnabled = config.pfEnabled ?? hasRole("PF_EE", "PF_ER");
    const esiEnabled = config.esiEnabled ?? hasRole("ESI_EE", "ESI_ER");
    const ptEnabled = config.profTaxEnabled ?? hasRole("PT");

    // PF: wage = (flagged earnings) x wageDays/daysInMonth, capped at the ceiling
    const pfCeiling = resolvePfCeiling(stat, period.year, period.month);
    let pfWageRaw = 0;
    let esiWageRaw = 0;
    let esiContractual = 0;
    for (const item of earnings) {
      const full = fullAmounts[item.code] || 0;
      if (item.includeInPFWage) pfWageRaw += full * wageRatio;
      if (item.includeInESIWage) {
        esiWageRaw += full * wageRatio;
        esiContractual += full;
      }
    }
    // CTC-sheet layout: employee shares are paid out of CTC on top of in-hand pay (not deducted from it)
    const eeFromCtc =
      stat.employeeSharesFromCtc !== false && !stat.employerShareFromGross;
    const pfWage = pfEnabled ? this.r2(Math.min(pfWageRaw, pfCeiling)) : 0;
    // PF amounts are rounded to pfRoundDecimals (default whole rupees). The total of both shares is rounded
    // once (as in the CTC sheet: ROUND(24% x Basic)) and split employer-first so the two shares add up to it.
    const pfDp = Number.isInteger(stat.pfRoundDecimals)
      ? stat.pfRoundDecimals
      : 0;
    const rdPf = (x: number) => {
      const f = 10 ** pfDp;
      return Math.round((x + Number.EPSILON) * f) / f;
    };
    const employerPf = pfEnabled ? rdPf((pfWage * stat.pfRate) / 100) : 0;
    const pfBothShares = pfEnabled ? rdPf((pfWage * stat.pfRate * 2) / 100) : 0;
    const employeePf = pfEnabled
      ? this.r2(pfBothShares - employerPf) + (vpfAmount || 0)
      : 0;
    const pfAdminCharge = pfEnabled
      ? rdPf((pfWage * stat.pfAdminRate) / 100)
      : 0;

    // ESI: eligibility on contractual gross, contribution on prorated wage
    const esiEligible =
      esiEnabled &&
      (stat.esiCeiling === null ||
        stat.esiCeiling === undefined ||
        esiContractual <= stat.esiCeiling);
    const esiWage = esiEligible ? this.r2(esiWageRaw) : 0;
    const employeeEsi = esiEligible
      ? this.r2((esiWage * stat.esiEmployeeRate) / 100)
      : 0;
    const employerEsi = esiEligible
      ? this.r2((esiWage * stat.esiEmployerRate) / 100)
      : 0;

    // Professional tax on earned gross
    const profTax = ptEnabled ? this.calcProfTax(grossEarnings, stat) : 0;

    const statAmount: Record<StatRole, number> = {
      PF_EE: employeePf,
      PF_ER: employerPf,
      ESI_EE: employeeEsi,
      ESI_ER: employerEsi,
      PT: profTax,
    };
    const SYNTH: Record<
      StatRole,
      { code: string; name: string; type: SalaryComponentType; sort: number }
    > = {
      PF_EE: {
        code: "pf_employee",
        name: "Employee Provident Fund",
        type: "EMPLOYEE_DEDUCTION",
        sort: 90,
      },
      PF_ER: {
        code: "pf_employer",
        name: "Employer Provident Fund",
        type: "EMPLOYER_CONTRIBUTION",
        sort: 91,
      },
      ESI_EE: {
        code: "esi_employee",
        name: "Employee ESI",
        type: "EMPLOYEE_DEDUCTION",
        sort: 92,
      },
      ESI_ER: {
        code: "esi_employer",
        name: "Employer ESI",
        type: "EMPLOYER_CONTRIBUTION",
        sort: 93,
      },
      PT: {
        code: "prof_tax",
        name: "Professional Tax",
        type: "EMPLOYEE_DEDUCTION",
        sort: 94,
      },
    };
    const roleActive: Record<StatRole, boolean> = {
      PF_EE: pfEnabled,
      PF_ER: pfEnabled,
      ESI_EE: esiEnabled,
      ESI_ER: esiEnabled,
      PT: ptEnabled,
    };

    const pushStat = (
      role: StatRole,
      src: Pick<
        CalculationComponentItem,
        "componentId" | "code" | "name" | "sortOrder" | "showInPayslip"
      > | null,
    ) => {
      const amt = statAmount[role];
      if (!roleActive[role] || amt <= 0) return;
      const d = SYNTH[role];
      // PT is a company cost when configured so; never shown as an employee deduction
      // Lines paid out of CTC (not deducted from the employee) are company cost; lines carved out of gross are deductions
      let type: SalaryComponentType = d.type;
      if (role === "PT" && stat.ptAsCompanyCost && !stat.ptDeductFromPay)
        type = "EMPLOYER_CONTRIBUTION";
      else if ((role === "PF_EE" || role === "ESI_EE") && eeFromCtc)
        type = "EMPLOYER_CONTRIBUTION";
      else if (
        (role === "PF_ER" || role === "ESI_ER") &&
        stat.employerShareFromGross
      )
        type = "EMPLOYEE_DEDUCTION";
      calculatedItems.push({
        componentId: src?.componentId,
        code: src?.code || d.code,
        name: src?.name || d.name,
        type,
        calcType: "STATUTORY",
        fullMonthlyAmount: amt,
        earnedAmount: amt,
        taxableAmount: 0,
        includeInPFWage: false,
        includeInESIWage: false,
        showInPayslip: src?.showInPayslip !== false,
        isStatutory: true,
        sortOrder: src?.sortOrder || d.sort,
      });
    };
    // one line per role: the template's component if present, otherwise a synthetic one
    (["PF_EE", "PF_ER", "ESI_EE", "ESI_ER", "PT"] as StatRole[]).forEach((r) =>
      pushStat(r, roleItems(r)[0] || null),
    );

    // Employer admin charge (company cost)
    if (pfEnabled && pfAdminCharge > 0) {
      calculatedItems.push({
        code: "pf_admin",
        name: "PF Admin Charges",
        type: "EMPLOYER_CONTRIBUTION",
        calcType: "STATUTORY",
        fullMonthlyAmount: pfAdminCharge,
        earnedAmount: pfAdminCharge,
        taxableAmount: 0,
        includeInPFWage: false,
        includeInESIWage: false,
        showInPayslip: true,
        isStatutory: true,
        sortOrder: 95,
      });
    }

    // ── 3. Other CTC deductions / employer contributions / employee deductions ──
    for (const item of ctcDeductionItems) {
      let fullAmt = item.value || 0;
      if (item.calcType === "FIXED" || item.calcType === "PERCENT_OF_CTC")
        fullAmt = fullAmounts[item.code] ?? fullAmt;
      const earnedAmt = this.r2(fullAmt * lopRatio);
      calculatedItems.push({
        componentId: item.componentId,
        code: item.code,
        name: item.name,
        type: item.type,
        calcType: item.calcType,
        fullMonthlyAmount: fullAmt,
        earnedAmount: earnedAmt,
        taxableAmount: 0,
        includeInPFWage: false,
        includeInESIWage: false,
        showInPayslip: item.showInPayslip !== false,
        sortOrder: item.sortOrder || 0,
      });
    }

    let otherDeductions = 0;
    for (const item of sortedItems.filter(
      (i) =>
        (i.type === "EMPLOYEE_DEDUCTION" || i.type === "ADJUSTMENT") &&
        !isStatItem(i),
    )) {
      let val = 0;
      if (item.calcType === "FIXED") val = item.value;
      else if (item.calcType === "PERCENT_OF_BASIC") {
        const basicAmt = basicComponent
          ? earnedAmounts[basicComponent.code] || 0
          : 0;
        val = this.r2((basicAmt * item.value) / 100);
      } else if (item.calcType === "PERCENT_OF_GROSS")
        val = this.r2((grossEarnings * item.value) / 100);
      if (!val) continue;
      otherDeductions += val;
      calculatedItems.push({
        componentId: item.componentId,
        code: item.code,
        name: item.name,
        type: item.type,
        calcType: item.calcType,
        fullMonthlyAmount: val,
        earnedAmount: val,
        taxableAmount: 0,
        includeInPFWage: false,
        includeInESIWage: false,
        showInPayslip: item.showInPayslip !== false,
        sortOrder: item.sortOrder || 0,
      });
    }
    for (const item of sortedItems.filter(
      (i) => i.type === "EMPLOYER_CONTRIBUTION" && !isStatItem(i),
    )) {
      if (item.calcType !== "FIXED") continue;
      calculatedItems.push({
        componentId: item.componentId,
        code: item.code,
        name: item.name,
        type: "EMPLOYER_CONTRIBUTION",
        calcType: item.calcType,
        fullMonthlyAmount: item.value,
        earnedAmount: item.value,
        taxableAmount: 0,
        includeInPFWage: false,
        includeInESIWage: false,
        showInPayslip: item.showInPayslip !== false,
        sortOrder: item.sortOrder || 0,
      });
    }

    // ── 4. Totals ────────────────────────────────────────────────────────────
    // Take-home = gross - employee PF/ESI (+VPF) - other deductions
    //           [- employer PF/ESI when the employer share is carved out of gross].
    // PF admin charge and PT are company costs and never reduce take-home.
    const employerShareOut = stat.employerShareFromGross
      ? employerPf + employerEsi
      : 0;
    const ptDeduction =
      !stat.ptAsCompanyCost || stat.ptDeductFromPay ? profTax : 0;
    const eePfDeducted = eeFromCtc
      ? pfEnabled
        ? vpfAmount || 0
        : 0
      : employeePf;
    const eeEsiDeducted = eeFromCtc ? 0 : employeeEsi;
    const totalDeductions = this.r2(
      eePfDeducted +
        eeEsiDeducted +
        otherDeductions +
        employerShareOut +
        ptDeduction,
    );
    const netPay = this.r2(grossEarnings - totalDeductions);

    // Company cost on top of gross (offer-letter "Final CTC" = gross + employerCost + misc):
    //  - PF admin charge and PT are always company cost;
    //  - PF / ESI shares are inside gross when carved out of it (employerShareFromGross),
    //    otherwise they are paid on top: employee share (without VPF) + employer share.
    const employeeSharesOnTop = stat.employerShareFromGross
      ? 0
      : employeePf -
        (pfEnabled ? vpfAmount || 0 : 0) +
        employerPf +
        employeeEsi +
        employerEsi;
    const employerCost = this.r2(
      pfAdminCharge +
        (stat.ptAsCompanyCost ? profTax : 0) +
        employeeSharesOnTop,
    );
    const finalCtc = this.r2(
      contractualGross + ctcDeductionTotalFull + employerCost,
    );

    return {
      annualCtc,
      monthlyCtc,
      grossEarnings,
      contractualGross,
      totalDeductions,
      netPay,
      employeePf,
      employerPf,
      pfAdminCharge,
      employeeEsi,
      employerEsi,
      profTax,
      miscCtc: ctcDeductionTotalEarned,
      pfWage,
      pfCeiling,
      esiWage,
      esiEligible,
      employerCost,
      finalCtc,
      items: calculatedItems,
    };
  }
}
