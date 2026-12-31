import { describe, expect, it } from '@jest/globals';
import { EMPLOYEE_CODE, formatEmployeeCode, nextEmployeeCode } from './employee-code';

describe('employee codes', () => {
  it('use the WEFIK style', () => {
    expect(formatEmployeeCode(2026, 1)).toBe('WFK-EMP-26-00001');
    expect(EMPLOYEE_CODE.test('WFK-EMP-26-00001')).toBe(true);
    expect(['IB_PK032002001', 'EMP001', '', 'WFK-EMP-2026-1'].some((c) => EMPLOYEE_CODE.test(c))).toBe(false);
  });
  it('use the year the person is added, and skip a code that is taken', async () => {
    let last = 6;
    const db = { $queryRaw: async (q: any, ...v: any[]) => (q[0].includes('INSERT') ? [{ last: ++last }] : v[1] === 'WFK-EMP-27-00007' ? [{ x: 1 }] : []) };
    expect(await nextEmployeeCode(db as any, 'o1', new Date('2027-05-01T10:00:00Z'))).toBe('WFK-EMP-27-00008');
  });
});
