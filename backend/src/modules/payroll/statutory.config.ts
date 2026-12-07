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

/** Money-model presets offered on the settings screen; anything else shows as "Custom". */
export const STATUTORY_MODEL_PRESETS = {
  /** Default: components add up to in-hand pay; PF (both shares), admin and PT are paid out of CTC on top. */
  CTC_SHEET: {
    employerShareFromGross: false,
    ptAsCompanyCost: true,
    ptDeductFromPay: false,
    employeeSharesFromCtc: true,
  },
  /** Older model: employee and employer PF/ESI are carved out of gross; PT is deducted from gross. */
  FROM_GROSS: {
    employerShareFromGross: true,
    ptAsCompanyCost: false,
    ptDeductFromPay: false,
    employeeSharesFromCtc: false,
  },
} as const;

export function statutoryModelOf(cfg: StatutoryConfig): keyof typeof STATUTORY_MODEL_PRESETS | "CUSTOM" {
  for (const [name, p] of Object.entries(STATUTORY_MODEL_PRESETS)) {
    if (Object.entries(p).every(([k, v]) => (cfg as any)[k] === v)) return name as any;
  }
  return "CUSTOM";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks a full statutory config sent by the settings screen and returns a clean copy.
 * Throws an Error whose message lists every problem (the controller turns it into a 400).
 */
export function validateStatutoryConfig(input: any): StatutoryConfig {
  const errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Send the statutory settings as an object.");
  }
  const num = (v: any, label: string, min: number, max: number) => {
    const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
    if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) {
      errors.push(`${label} must be a number from ${min} to ${max}.`);
      return min;
    }
    return Math.round(n * 100) / 100;
  };
  const bool = (v: any, label: string) => {
    if (typeof v !== "boolean") errors.push(`${label} must be true or false.`);
    return v === true;
  };

  // PF wage ceilings: at least one, valid dates, no duplicate dates, sorted by date.
  const pfCeilings: PfCeilingEntry[] = [];
  if (!Array.isArray(input.pfCeilings) || !input.pfCeilings.length) {
    errors.push("Add at least one PF wage ceiling.");
  } else if (input.pfCeilings.length > 20) {
    errors.push("At most 20 PF wage ceilings.");
  } else {
    const seen = new Set<string>();
    input.pfCeilings.forEach((e: any, i: number) => {
      const from = String(e?.from ?? "").trim();
      const d = new Date(`${from}T00:00:00Z`);
      if (!ISO_DATE.test(from) || isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== from) {
        errors.push(`PF ceiling ${i + 1}: the start date must be a real date (YYYY-MM-DD).`);
        return;
      }
      if (seen.has(from)) errors.push(`PF ceiling ${i + 1}: ${from} is listed twice.`);
      seen.add(from);
      pfCeilings.push({ from, ceiling: num(e?.ceiling, `PF ceiling ${i + 1} amount`, 1, 10_000_000) });
    });
    pfCeilings.sort((a, b) => a.from.localeCompare(b.from));
  }

  // PT slabs: ascending upper limits, the last one open-ended (upTo null).
  const ptSlabs: PtSlab[] = [];
  if (!Array.isArray(input.ptSlabs) || !input.ptSlabs.length) {
    errors.push("Add at least one professional tax slab (one slab of 0 means no PT).");
  } else if (input.ptSlabs.length > 30) {
    errors.push("At most 30 professional tax slabs.");
  } else {
    let prev = -1;
    input.ptSlabs.forEach((s: any, i: number) => {
      const last = i === input.ptSlabs.length - 1;
      const raw = s?.upTo;
      let upTo: number | null = null;
      if (last) {
        if (raw !== null && raw !== undefined && raw !== "") errors.push("The last PT slab must have no upper limit (it covers everything above).");
      } else {
        upTo = num(raw, `PT slab ${i + 1} upper limit`, 0, 100_000_000);
        if (upTo <= prev) errors.push(`PT slab ${i + 1}: upper limits must go up from slab to slab.`);
        prev = upTo;
      }
      ptSlabs.push({ upTo, amount: num(s?.amount, `PT slab ${i + 1} amount`, 0, 100_000) });
    });
  }

  const esiCeiling =
    input.esiCeiling === null || input.esiCeiling === undefined || input.esiCeiling === ""
      ? null
      : num(input.esiCeiling, "ESI wage limit", 1, 10_000_000);

  const pfRoundDecimals = input.pfRoundDecimals;
  if (pfRoundDecimals !== 0 && pfRoundDecimals !== 2) errors.push("PF rounding must be 0 (whole rupees) or 2 (paise).");

  const cfg: StatutoryConfig = {
    pfCeilings,
    pfRate: num(input.pfRate, "PF rate", 0, 100),
    pfAdminRate: num(input.pfAdminRate, "PF admin charge", 0, 100),
    esiCeiling,
    esiEmployeeRate: num(input.esiEmployeeRate, "ESI employee rate", 0, 100),
    esiEmployerRate: num(input.esiEmployerRate, "ESI employer rate", 0, 100),
    ptSlabs,
    employerShareFromGross: bool(input.employerShareFromGross, "employerShareFromGross"),
    ptAsCompanyCost: bool(input.ptAsCompanyCost, "ptAsCompanyCost"),
    ptDeductFromPay: bool(input.ptDeductFromPay, "ptDeductFromPay"),
    employeeSharesFromCtc: bool(input.employeeSharesFromCtc, "employeeSharesFromCtc"),
    pfRoundDecimals: pfRoundDecimals === 2 ? 2 : 0,
  };
  if (errors.length) throw new Error(errors.join(" "));
  return cfg;
}
