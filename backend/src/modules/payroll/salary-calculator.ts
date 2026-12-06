/**
 * Core salary calculation engine — WefikHR
 *
 * Calculation order:
 *  1. Earnings: pct_ctc → pct_basic → fixed → remainder → pct_gross (additive, night shift etc.)
 *  2. Statutory: PF (on basic), ESI (on contractual gross, not LOP-reduced)
 *  3. Deductions: template components → PF → ESI
 *
 * lopRatio: presentDays / workingDays (1.0 = full month)
 * contractualGross: the FULL monthly gross from salary structure (used for ESI threshold)
 */

export interface ComponentDef {
  id?: string;
  name: string;
  code: string;
  componentType: 'EARNING' | 'DEDUCTION';
  calcType: 'pct_ctc' | 'pct_basic' | 'pct_gross' | 'fixed' | 'remainder' | 'slab' | 'custom_fixed';
  calcValue: number;
  sortOrder: number;
  isActive: boolean;
  showInPayslip: boolean;
  isMandatory?: boolean;
  isCustom?: boolean;
  includeInPFWage?: boolean;
  includeInESIWage?: boolean;
}

export interface TemplateConfig {
  pfEnabled: boolean;
  pfRate?: number;
  pfAdminCharge?: number;
  esiEnabled: boolean;
  profTaxEnabled: boolean;
  profTaxSlab?: boolean;
  profTaxFixed?: number;
  miscCtcEnabled?: boolean;
  miscCtcAmount?: number;
  miscCtcLabel?: string;
}

export interface CalcResult {
  components: { code: string; name: string; type: string; amount: number; showInPayslip: boolean; isDeleted?: boolean; isCustom?: boolean; hours?: number }[];
  earnings: Record<string, number>;
  deductions: Record<string, number>;
  gross: number;           // earned gross after LOP
  contractualGross: number; // full monthly gross (no LOP) — for ESI threshold
  totalDeductions: number;
  inHandSalary: number;
  pfEmployee: number;
  pfEmployer: number;
  pfAdminCharge: number;
  esiEmployee: number;
  esiEmployer: number;
  profTax: number;
  miscCtc: number;
  finalCtc: number;
}

/** Professional Tax slab — based on earned monthly gross */
export function calcProfTax(monthlyGross: number): number {
  if (monthlyGross <= 10000) return 0;
  if (monthlyGross <= 15000) return 110;
  if (monthlyGross <= 25000) return 130;
  if (monthlyGross <= 40000) return 150;
  return 200;
}

export function r2(n: number): number { return Math.round(n * 100) / 100; }

export function calculateSalary(
  ctcAnnual: number,
  components: ComponentDef[],
  template: TemplateConfig,
  pfOptIn: boolean,
  vpfAmount = 0,
  lopRatio = 1,           // presentDays / workingDays
  contractualGrossOverride?: number, // pass s.grossSalary for ESI check
): CalcResult {
  const monthlyCtc = r2(ctcAnnual / 12);
  const earned = r2(monthlyCtc * lopRatio);  // pro-rated CTC

  const active = components.filter(c => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const earnings: Record<string, number> = {};
  const deductions: Record<string, number> = {};
  const resultComponents: CalcResult['components'] = [];

  // ── Pass 1: pct_ctc, pct_basic, fixed (compute FULL amounts for payslip, scaled for DB) ─────────────
  const fullMonthlyCtc = r2(ctcAnnual / 12);
  const fullEarnings: Record<string, number> = {};

  for (const c of active.filter(c => c.componentType === 'EARNING'
    && c.calcType !== 'remainder' && c.calcType !== 'pct_gross')) {
    if ((c as any).isDeleted) {
      resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: 0, showInPayslip: c.showInPayslip, isDeleted: true });
      continue;
    }
    let fullAmount = 0;
    switch (c.calcType) {
      case 'pct_ctc': fullAmount = r2(fullMonthlyCtc * c.calcValue / 100); break;
      case 'pct_basic': fullAmount = r2((fullEarnings['basic'] ?? 0) * c.calcValue / 100); break;
      case 'fixed': fullAmount = r2(c.calcValue); break;
      case 'custom_fixed': fullAmount = r2(c.calcValue); break;
    }
    fullEarnings[c.code] = fullAmount;

    // Scale for actual DB storage
    let earnedAmount = r2(fullAmount * lopRatio);
    // Fixed custom ones shouldn't scale if they are meant to be absolute, but we follow standard lopRatio for all earnings here
    if (c.calcType === 'custom_fixed') earnedAmount = fullAmount; // usually custom fixed are exact
    else earnedAmount = r2(fullAmount * lopRatio);

    earnings[c.code] = earnedAmount;

    // Push the FULL amount to the payslip component so user sees Total Salary
    resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: fullAmount, showInPayslip: c.showInPayslip, isCustom: (c as any).isCustom });
  }

  // ── Pass 2: remainder = earned - sum of all above ────────────────────────────
  const fullSumBeforeRemainder = Object.values(fullEarnings).reduce((s, v) => s + v, 0);
  for (const c of active.filter(c => c.componentType === 'EARNING' && c.calcType === 'remainder')) {
    if ((c as any).isDeleted) {
      resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: 0, showInPayslip: c.showInPayslip, isDeleted: true });
      continue;
    }
    const fullAmount = r2(Math.max(0, fullMonthlyCtc - fullSumBeforeRemainder));
    fullEarnings[c.code] = fullAmount;

    const earnedAmount = r2(fullAmount * lopRatio);
    earnings[c.code] = earnedAmount;

    resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: fullAmount, showInPayslip: c.showInPayslip, isCustom: (c as any).isCustom });
  }

  const earnedGross = r2(Object.values(earnings).reduce((s, v) => s + v, 0));
  const fullGrossBeforeNight = r2(Object.values(fullEarnings).reduce((s, v) => s + v, 0));

  // ── Pass 3: pct_gross (Night Shift Allowance etc.) — ADDITIVE on top ────────
  let nightShiftAdd = 0;
  let fullNightShiftAdd = 0;
  for (const c of active.filter(c => c.componentType === 'EARNING' && c.calcType === 'pct_gross')) {
    if ((c as any).isDeleted) {
      resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: 0, showInPayslip: c.showInPayslip, isDeleted: true });
      continue;
    }
    const fullAmount = r2(fullGrossBeforeNight * c.calcValue / 100);
    const earnedAmount = r2(earnedGross * c.calcValue / 100);

    earnings[c.code] = earnedAmount;
    nightShiftAdd += earnedAmount;
    fullNightShiftAdd += fullAmount;

    resultComponents.push({ code: c.code, name: c.name, type: 'EARNING', amount: fullAmount, showInPayslip: c.showInPayslip, isCustom: (c as any).isCustom });
  }

  const finalGross = r2(earnedGross + nightShiftAdd);
  const finalFullGross = r2(fullGrossBeforeNight + fullNightShiftAdd);

  // Calculate LOP Deduction
  const lopDeductionAmount = r2(finalFullGross - finalGross);
  if (lopDeductionAmount > 0) {
    resultComponents.push({ code: 'lop', name: 'Loss of Pay (Pro-rata)', type: 'DEDUCTION', amount: lopDeductionAmount, showInPayslip: true });
  }

  // Contractual gross = full month gross (no LOP) — used for ESI eligibility
  // BUG 6 FIX: ESI threshold on contractual gross, not earned
  const contractualGross = contractualGrossOverride ?? r2(monthlyCtc);

  // ── Statutory: PF ─────────────────────────────────────────────────────────
  // PF mandatory rule disabled per user request
  const pfMandatory = false;
  const pfActive = pfOptIn && template.pfEnabled;

  // Calculate dynamic PF Wage based on component flags
  let pfWage = 0;
  for (const c of active.filter(c => c.componentType === 'EARNING' && c.includeInPFWage)) {
    pfWage += (earnings[c.code] ?? 0);
  }

  // Strictly cap the PF Wage at 15,000
  if (pfWage > 15000) {
    pfWage = 15000;
  }

  const pfEmployee = pfActive ? r2(pfWage * ((template.pfRate ?? 12) / 100)) + vpfAmount : 0;
  const pfEmployer = pfActive ? r2(pfWage * ((template.pfRate ?? 12) / 100)) : 0;
  let pfAdminChg = pfActive ? r2(pfWage * ((template.pfAdminCharge ?? 0.5) / 100)) : 0;
  if (pfActive && pfWage >= 15000) {
    pfAdminChg = 150;
  }

  // ── Statutory: ESI ────────────────────────────────────────────────────────
  // BUG 6 FIX: ESI eligibility based on contractual gross, not earned gross
  const esiActive = template.esiEnabled && contractualGross <= 21000;

  // Calculate dynamic ESI Wage based on component flags
  let esicWage = 0;
  for (const c of active.filter(c => c.componentType === 'EARNING' && c.includeInESIWage)) {
    esicWage += (earnings[c.code] ?? 0);
  }

  const esiEmployee = esiActive ? r2(esicWage * 0.0075) : 0;  // deducted on actual earned ESI wage
  const esiEmployer = esiActive ? r2(esicWage * 0.0325) : 0;

  // ── Deduction components (Prof Tax slab etc.) ────────────────────────────
  const basicEarned = earnings['basic'] ?? 0;
  for (const c of active.filter(c => c.componentType === 'DEDUCTION')) {
    if ((c as any).isDeleted) {
      resultComponents.push({ code: c.code, name: c.name, type: 'DEDUCTION', amount: 0, showInPayslip: c.showInPayslip, isDeleted: true });
      continue;
    }
    let amount = 0;
    switch (c.calcType) {
      case 'fixed': amount = r2(c.calcValue); break;
      case 'custom_fixed': amount = r2(c.calcValue); break;
      case 'pct_basic': amount = r2(basicEarned * c.calcValue / 100); break;
      case 'pct_gross': amount = r2(finalGross * c.calcValue / 100); break;
      // Prof Tax slab: on earned gross (what they actually got this month)
      case 'slab': amount = template.profTaxEnabled ? ((template.profTaxSlab ?? true) ? calcProfTax(finalGross) : r2(template.profTaxFixed ?? 0)) : 0; break;
    }
    deductions[c.code] = amount;
    resultComponents.push({ code: c.code, name: c.name, type: 'DEDUCTION', amount, showInPayslip: c.showInPayslip, isCustom: (c as any).isCustom });
  }

  if (pfEmployee > 0) {
    deductions['pf_employee'] = pfEmployee;
    resultComponents.push({ code: 'pf_employee', name: 'PF (Employee)', type: 'DEDUCTION', amount: pfEmployee, showInPayslip: true });
  }
  if (esiEmployee > 0) {
    deductions['esi_employee'] = esiEmployee;
    resultComponents.push({ code: 'esi_employee', name: 'ESI (Employee)', type: 'DEDUCTION', amount: esiEmployee, showInPayslip: true });
  }

  const totalDeductions = r2(Object.values(deductions).reduce((s, v) => s + v, 0) + (lopDeductionAmount > 0 ? lopDeductionAmount : 0));
  const inHandSalary = r2(finalFullGross - totalDeductions);
  const miscCtc = template.miscCtcEnabled ? r2(template.miscCtcAmount * lopRatio) : 0;
  const finalCtc = r2(finalGross + pfEmployer + pfAdminChg + miscCtc);

  return {
    components: resultComponents, earnings, deductions,
    gross: finalFullGross,
    contractualGross,
    totalDeductions, inHandSalary,
    pfEmployee, pfEmployer, pfAdminCharge: pfAdminChg,
    esiEmployee, esiEmployer,
    profTax: deductions['prof_tax'] ?? 0,
    miscCtc, finalCtc,
  };
}

/** Default component sets */
export const DEFAULT_COMPONENTS: Record<string, Partial<ComponentDef>[]> = {
  FULL_TIME_NO_PF: [
    { name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 57, sortOrder: 1, isMandatory: true, includeInPFWage: true, includeInESIWage: true },
    { name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, includeInESIWage: true },
    { name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, includeInESIWage: true, includeInPFWage: true },
    { name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true },
  ],
  FULL_TIME_PF: [
    { name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 51, sortOrder: 1, isMandatory: true, includeInPFWage: true, includeInESIWage: true },
    { name: 'HRA', code: 'hra', componentType: 'EARNING', calcType: 'pct_basic', calcValue: 40, sortOrder: 2, includeInESIWage: true },
    { name: 'Travel Allowance', code: 'ta', componentType: 'EARNING', calcType: 'remainder', calcValue: 0, sortOrder: 3, includeInESIWage: true, includeInPFWage: true },
    { name: 'Professional Tax', code: 'prof_tax', componentType: 'DEDUCTION', calcType: 'slab', calcValue: 0, sortOrder: 1, isMandatory: true },
  ],
  CONTRACTUAL: [
    { name: 'Basic', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, includeInPFWage: true, includeInESIWage: true },
    { name: 'Beverage Allowance', code: 'bev_allow', componentType: 'EARNING', calcType: 'fixed', calcValue: 0, sortOrder: 2 },
  ],
  INTERNSHIP: [
    { name: 'Stipend', code: 'basic', componentType: 'EARNING', calcType: 'pct_ctc', calcValue: 100, sortOrder: 1, isMandatory: true, includeInPFWage: true, includeInESIWage: true },
  ],
};
