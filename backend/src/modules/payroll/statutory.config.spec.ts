import { describe, it, expect } from '@jest/globals';
import {
  DEFAULT_STATUTORY_CONFIG as CFG,
  calcProfTaxFromSlabs,
  mergeStatutoryConfig,
  resolvePfCeiling,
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
