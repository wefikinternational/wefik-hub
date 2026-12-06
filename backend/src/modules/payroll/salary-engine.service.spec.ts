import { describe, it, expect } from '@jest/globals';
import { SalaryEngineService, CalculationComponentItem } from './salary-engine.service';

/**
 * Regression tests for the CTC-sheet model (CLAUDE.md §8b). The numbers are the company's
 * own salary sheets, verified to the rupee when the engine was written.
 */
const engine = new SalaryEngineService();

const earnings: CalculationComponentItem[] = [
  { code: 'basic', name: 'Basic', type: 'EARNING' as any, calcType: 'PERCENT_OF_GROSS' as any, value: 57, includeInPFWage: true, includeInESIWage: true, roundTo: 0, sortOrder: 10 },
  { code: 'hra', name: 'House Rent Allowance', type: 'EARNING' as any, calcType: 'PERCENT_OF_BASIC' as any, value: 40, includeInESIWage: true, roundTo: 0, sortOrder: 20 },
  { code: 'ta', name: 'Travel Allowance', type: 'EARNING' as any, calcType: 'REMAINDER' as any, value: 0, includeInESIWage: true, sortOrder: 30 },
];
const misc: CalculationComponentItem = { code: 'misc', name: 'Miscellaneous Company Expenses', type: 'CTC_DEDUCTION' as any, calcType: 'FIXED' as any, value: 2500, sortOrder: 110 };
const amount = (r: any, code: string) => r.items.find((i: any) => i.code === code)?.fullMonthlyAmount;

describe('SalaryEngineService – CTC sheet model, Full Time With PF', () => {
  const withPf = { pfEnabled: true, esiEnabled: true, profTaxEnabled: true, inputMode: 'CTC' as const, period: { year: 2026, month: 12 } };

  it('sheet 1: monthly CTC 48,700 -> in-hand 40,315 (Basic 22,980 / HRA 9,192 / TA 8,143)', () => {
    const r = engine.calculateSalary(48700 * 12, [...earnings, misc], withPf);
    expect(r.grossEarnings).toBe(40315);
    expect(amount(r, 'basic')).toBe(22980);
    expect(amount(r, 'hra')).toBe(9192);
    expect(amount(r, 'ta')).toBe(8143);
    expect(r.employeePf + r.employerPf).toBe(5515);
    expect(r.pfAdminCharge).toBe(230);
    expect(r.profTax).toBe(140);
    expect(r.esiEligible).toBe(false);
  });

  it('sheet 2: CTC 40,150 with the old PT 150 -> 32,823 (18,709 / 7,484 / 6,630)', () => {
    const r = engine.calculateSalary(40150 * 12, [...earnings, misc], {
      ...withPf,
      statutory: { ptSlabs: [{ upTo: 10000, amount: 0 }, { upTo: 15000, amount: 110 }, { upTo: 25000, amount: 130 }, { upTo: 40000, amount: 150 }, { upTo: null, amount: 200 }] },
    });
    expect(r.grossEarnings).toBe(32823);
    expect(amount(r, 'basic')).toBe(18709);
    expect(amount(r, 'hra')).toBe(7484);
    expect(amount(r, 'ta')).toBe(6630);
    expect(r.employeePf + r.employerPf).toBe(4490);
    expect(r.pfAdminCharge).toBe(187);
  });

  it('the parts always add up to the CTC (within the reported gap)', () => {
    for (const ctc of [25000, 36000, 48700, 60000, 95000]) {
      const r = engine.calculateSalary(ctc * 12, [...earnings, misc], withPf);
      const total = r.grossEarnings + r.employeePf + r.employerPf + r.pfAdminCharge + r.profTax + r.miscCtc + (r.esiEligible ? r.employeeEsi + r.employerEsi : 0);
      expect(Math.abs(total - ctc)).toBeLessThanOrEqual(Math.max(5, r.ctcGap ?? 0));
    }
  });
});

describe('SalaryEngineService – statutory rules', () => {
  it('no PF / ESI lines when the template has them switched off', () => {
    const r = engine.calculateSalary(30000 * 12, earnings, { pfEnabled: false, esiEnabled: false, profTaxEnabled: false, inputMode: 'CTC', period: { year: 2026, month: 12 } });
    expect(r.employeePf).toBe(0);
    expect(r.employerPf).toBe(0);
    expect(r.employeeEsi).toBe(0);
    expect(r.profTax).toBe(0);
    expect(r.grossEarnings).toBe(30000);
  });

  it('ESI applies only while contractual gross is at most 21,000', () => {
    const cfg = { pfEnabled: false, esiEnabled: true, profTaxEnabled: false, period: { year: 2026, month: 12 } };
    const low = engine.calculateSalary(18000 * 12, earnings, cfg);
    const high = engine.calculateSalary(60000 * 12, earnings, cfg);
    expect(low.esiEligible).toBe(true);
    expect(low.employeeEsi).toBeGreaterThan(0);
    expect(high.esiEligible).toBe(false);
    expect(high.employeeEsi).toBe(0);
  });

  it('PF wage is capped at the month ceiling (15,000 before Sep 2026, 25,000 after)', () => {
    const big = [{ ...earnings[0], value: 100 }];
    const cfg = { pfEnabled: true, esiEnabled: false, profTaxEnabled: false };
    expect(engine.calculateSalary(100000 * 12, big, { ...cfg, period: { year: 2026, month: 8 } }).pfWage).toBe(15000);
    expect(engine.calculateSalary(100000 * 12, big, { ...cfg, period: { year: 2026, month: 12 } }).pfWage).toBe(25000);
  });

  it('a deduction whose name contains "esi" or "pf" is not treated as statutory', () => {
    const items = [...earnings, { code: 'residence_rent', name: 'Residence PF-free rent recovery', type: 'EMPLOYEE_DEDUCTION' as any, calcType: 'FIXED' as any, value: 500, sortOrder: 50 }];
    const r = engine.calculateSalary(30000 * 12, items, { pfEnabled: false, esiEnabled: false, profTaxEnabled: false, period: { year: 2026, month: 12 } });
    expect(r.items.find((i) => i.code === 'residence_rent')?.fullMonthlyAmount).toBe(500);
    expect(r.employeeEsi).toBe(0);
    expect(r.employeePf).toBe(0);
  });
});
