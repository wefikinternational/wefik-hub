import { describe, it, expect } from '@jest/globals';
import {
  DEFAULT_STATUTORY_CONFIG as CFG,
  calcProfTaxFromSlabs,
  mergeStatutoryConfig,
  resolvePfCeiling,
  statutoryModelOf,
  validateStatutoryConfig,
  STATUTORY_MODEL_PRESETS,
  DEFAULT_STATUTORY_CONFIG,
} from './statutory.config';

describe('resolvePfCeiling', () => {
  it('is 15,000 before 17 Sep 2026', () => {
    expect(resolvePfCeiling(CFG, 2026, 8)).toBe(15000);
  });
  it('is day-weighted in September 2026 (16 days at 15k, 14 at 25k)', () => {
    expect(resolvePfCeiling(CFG, 2026, 9)).toBe(19666.67);
  });
  it('is 25,000 from October 2026', () => {
    expect(resolvePfCeiling(CFG, 2026, 10)).toBe(25000);
    expect(resolvePfCeiling(CFG, 2027, 2)).toBe(25000);
  });
});

describe('calcProfTaxFromSlabs (West Bengal)', () => {
  const pt = (g: number) => calcProfTaxFromSlabs(CFG.ptSlabs, g);
  it.each([
    [0, 0], [20000, 0], [20001, 100], [30000, 100], [30001, 140],
    [40315, 140], [50000, 140], [50001, 170], [100000, 170], [100001, 208],
  ])('gross %d -> PT %d', (gross, expected) => {
    expect(pt(gross)).toBe(expected);
  });
});

describe('mergeStatutoryConfig', () => {
  it('returns the defaults for empty / bad input', () => {
    expect(mergeStatutoryConfig(null)).toEqual(CFG);
    expect(mergeStatutoryConfig('x' as any)).toEqual(CFG);
  });
  it('applies overrides and ignores undefined values', () => {
    const m = mergeStatutoryConfig({ employerShareFromGross: true, pfRate: undefined });
    expect(m.employerShareFromGross).toBe(true);
    expect(m.pfRate).toBe(12);
    expect(m.esiCeiling).toBe(21000);
  });
});
const clone = () => JSON.parse(JSON.stringify(DEFAULT_STATUTORY_CONFIG));

describe("validateStatutoryConfig", () => {
  it("accepts the defaults unchanged", () => {
    expect(validateStatutoryConfig(clone())).toEqual(DEFAULT_STATUTORY_CONFIG);
  });

  it("sorts PF ceilings by date and accepts a null ESI limit", () => {
    const c = clone();
    c.pfCeilings = [{ from: "2026-09-17", ceiling: 25000 }, { from: "2000-01-01", ceiling: "15000" }];
    c.esiCeiling = null;
    const out = validateStatutoryConfig(c);
    expect(out.pfCeilings.map((e) => e.from)).toEqual(["2000-01-01", "2026-09-17"]);
    expect(out.pfCeilings[0].ceiling).toBe(15000);
    expect(out.esiCeiling).toBeNull();
  });

  it("refuses bad dates, rates, slab order and an upper limit on the last slab", () => {
    const c = clone();
    c.pfCeilings = [{ from: "2026-02-30", ceiling: 15000 }];
    c.pfRate = 120;
    c.ptSlabs = [{ upTo: 30000, amount: 100 }, { upTo: 20000, amount: 140 }, { upTo: 50000, amount: 200 }];
    c.pfRoundDecimals = 1;
    let msg = "";
    try { validateStatutoryConfig(c); } catch (e: any) { msg = e.message; }
    expect(msg).toContain("real date");
    expect(msg).toContain("PF rate");
    expect(msg).toContain("go up");
    expect(msg).toContain("last PT slab");
    expect(msg).toContain("PF rounding");
  });

  it("refuses duplicate ceiling dates and empty lists", () => {
    const c = clone();
    c.pfCeilings = [{ from: "2000-01-01", ceiling: 1 }, { from: "2000-01-01", ceiling: 2 }];
    expect(() => validateStatutoryConfig(c)).toThrow(/listed twice/);
    const d = clone();
    d.ptSlabs = [];
    expect(() => validateStatutoryConfig(d)).toThrow(/professional tax slab/);
  });

  it("drops unknown keys", () => {
    const c = { ...clone(), evil: 1 };
    expect((validateStatutoryConfig(c) as any).evil).toBeUndefined();
  });
});

describe("statutoryModelOf", () => {
  it("names the presets and falls back to CUSTOM", () => {
    expect(statutoryModelOf(DEFAULT_STATUTORY_CONFIG)).toBe("CTC_SHEET");
    expect(statutoryModelOf(mergeStatutoryConfig(STATUTORY_MODEL_PRESETS.FROM_GROSS))).toBe("FROM_GROSS");
    expect(statutoryModelOf(mergeStatutoryConfig({ ptDeductFromPay: true }))).toBe("CUSTOM");
  });
});
