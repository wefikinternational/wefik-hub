/**
 * Statutory configuration for payroll (PF / ESI / Professional Tax).
 * Defaults can be overridden per organisation (Organization.statutoryConfig JSON).
 */
export interface PfCeilingEntry {
  /** ISO date (YYYY-MM-DD) from which this ceiling applies */
  from: string;
  ceiling: number;
}

export interface PtSlab {
  /** Upper bound of monthly gross (inclusive). null = no upper bound */
  upTo: number | null;
  amount: number;
}

export interface StatutoryConfig {
  pfCeilings: PfCeilingEntry[];
  /** EE and ER PF rate in percent */
  pfRate: number;
  /** PF admin charge (incl. EDLI) as percent of capped PF wage */
  pfAdminRate: number;
  /** ESI applies only while contractual gross <= this; null disables the check */
  esiCeiling: number | null;
  esiEmployeeRate: number;
  esiEmployerRate: number;
  ptSlabs: PtSlab[];
  /** Employer PF/ESI share is carved out of gross pay (not added on top of it) */
  employerShareFromGross: boolean;
  /** PT is a company cost and is not deducted from take-home */
  ptAsCompanyCost: boolean;
  /** PT is also deducted from the employee's take-home (it stays in CTC when ptAsCompanyCost) */
  ptDeductFromPay: boolean;
  /**
   * Offer-letter / CTC-sheet layout: the components add up to the employee's in-hand pay and the
   * employee PF/ESI share, employer share, PF admin and PT are all paid out of CTC on top of it
   * (CTC = in-hand + 24% PF + 1% admin + PT + misc). Employee shares then do not reduce take-home.
   * Only applies when employerShareFromGross is false.
   */
  employeeSharesFromCtc: boolean;
  /** Decimals kept for PF and PF admin amounts: 0 = whole rupees (as in the CTC sheet / EPFO), 2 = paise */
  pfRoundDecimals: number;
}

export const DEFAULT_STATUTORY_CONFIG: StatutoryConfig = {
  pfCeilings: [
    { from: "2000-01-01", ceiling: 15000 },
    // EPFO S.O. 5109(E): wage ceiling raised to 25,000 from 17 Sept 2026
    { from: "2026-09-17", ceiling: 25000 },
  ],
  pfRate: 12,
  pfAdminRate: 1,
  esiCeiling: 21000,
  esiEmployeeRate: 0.75,
  esiEmployerRate: 3.25,
  // West Bengal professional tax (updated regime)
  ptSlabs: [
    { upTo: 20000, amount: 0 },
    { upTo: 30000, amount: 100 },
    { upTo: 50000, amount: 140 },
    { upTo: 100000, amount: 170 },
    { upTo: null, amount: 208 },
  ],
  // CTC-sheet model: in-hand pool + PF(24%) + admin(1%) + PT + misc = CTC (PF/PT are paid out of CTC)
  employerShareFromGross: false,
  ptAsCompanyCost: true,
  ptDeductFromPay: false,
  employeeSharesFromCtc: true,
  pfRoundDecimals: 0,
};

export function mergeStatutoryConfig(
  override?: Partial<StatutoryConfig> | null,
): StatutoryConfig {
  const o = (
    override && typeof override === "object" ? override : {}
  ) as Partial<StatutoryConfig>;
  return {
    ...DEFAULT_STATUTORY_CONFIG,
    ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)),
  } as StatutoryConfig;
}

/**
 * PF wage ceiling for a payroll month. If the ceiling changes inside the month
 * (e.g. Sept 2026: 15,000 until the 16th, 25,000 from the 17th) the ceiling is
 * the day-weighted average for that month.
 */
export function resolvePfCeiling(
  cfg: StatutoryConfig,
  year: number,
  month: number,
): number {
  const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const sorted = [...cfg.pfCeilings].sort((a, b) =>
    a.from.localeCompare(b.from),
  );
  let total = 0;
  for (let d = 1; d <= dim; d++) {
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    let c = sorted[0]?.ceiling ?? 15000;
    for (const e of sorted) if (e.from <= iso) c = e.ceiling;
    total += c;
  }
  return Math.round((total / dim) * 100) / 100;
}

export function calcProfTaxFromSlabs(
  slabs: PtSlab[],
  monthlyGross: number,
): number {
  for (const s of slabs) {
    if (s.upTo === null || monthlyGross <= s.upTo) return s.amount;
  }
  return 0;
}
