import { describe, it, expect, jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertEmployeesInOrg, assertLeavePoliciesInOrg, assertShiftsInOrg, findEmployeeInOrg, isHrSide } from './tenant.util';

const db = (count: number) => ({
  employee: { count: jest.fn(async () => count), findFirst: jest.fn(async (_a: any) => null) },
  leavePolicy: { count: jest.fn(async () => count) },
  shiftMaster: { count: jest.fn(async () => count) },
});

describe('assertEmployeesInOrg', () => {
  it('needs an org', async () => {
    await expect(assertEmployeesInOrg(db(0), '', ['e1'])).rejects.toThrow(BadRequestException);
  });
  it('does nothing for an empty / blank list', async () => {
    const d = db(0);
    await assertEmployeesInOrg(d, 'org1', [null, undefined, '']);
    expect(d.employee.count).not.toHaveBeenCalled();
  });
  it('dedupes ids and scopes the count by org', async () => {
    const d = db(2);
    await assertEmployeesInOrg(d, 'org1', ['e1', 'e2', 'e1']);
    expect(d.employee.count).toHaveBeenCalledWith({ where: { id: { in: ['e1', 'e2'] }, orgId: 'org1' } });
  });
  it('gives a 404 when any id is missing or in another org', async () => {
    await expect(assertEmployeesInOrg(db(1), 'org1', ['e1', 'e2'])).rejects.toThrow(NotFoundException);
  });
});

describe('policy / shift checks', () => {
  it('404 on foreign leave policy or shift', async () => {
    await expect(assertLeavePoliciesInOrg(db(0), 'org1', ['p1'])).rejects.toThrow(NotFoundException);
    await expect(assertShiftsInOrg(db(0), 'org1', ['s1'])).rejects.toThrow(NotFoundException);
  });
  it('pass when all ids belong to the org', async () => {
    await expect(assertLeavePoliciesInOrg(db(1), 'org1', ['p1'])).resolves.toBeUndefined();
    await expect(assertShiftsInOrg(db(1), 'org1', ['s1', 's1'])).resolves.toBeUndefined();
  });
});

describe('findEmployeeInOrg', () => {
  it('always filters by org', async () => {
    const d = db(0);
    await findEmployeeInOrg(d, 'org1', 'a@b.com');
    const arg: any = d.employee.findFirst.mock.calls[0][0];
    expect(arg.where.orgId).toBe('org1');
  });
  it('returns null for an empty id and needs an org', async () => {
    expect(await findEmployeeInOrg(db(0), 'org1', '')).toBeNull();
    await expect(findEmployeeInOrg(db(0), '', 'x')).rejects.toThrow(BadRequestException);
  });
});

describe('isHrSide', () => {
  it.each([
    [{ role: 'ORG_ADMIN' }, true], [{ role: 'HR_MANAGER' }, true], [{ role: 'SUPER_ADMIN' }, true],
    [{ isApiKey: true, role: 'ORG_ADMIN' }, true], [{ role: 'REPORTING_MANAGER' }, false],
    [{ role: 'EMPLOYEE' }, false], [null, false],
  ])('%p -> %p', (user, expected) => {
    expect(isHrSide(user)).toBe(expected);
  });
});
