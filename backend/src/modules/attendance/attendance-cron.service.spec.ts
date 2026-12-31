import { describe, it, expect } from '@jest/globals';
import { AttendanceCronService } from './attendance-cron.service';

/** Auto clock-out with a fake Prisma: checks the batched shift lookup and the per-org caches. */
function setup(records: any[], assignments: any[], strict: any = null) {
  const updates: any[] = [];
  const calls = { assignments: 0, strict: 0, workDay: 0 };
  const prisma: any = {
    attendance: {
      findMany: async () => records,
      update: async ({ where, data }: any) => { updates.push({ id: where.id, ...data }); return {}; },
    },
    shiftAssignment: {
      findMany: async ({ where }: any) => {
        calls.assignments++;
        return assignments
          .filter((a) => where.employeeId.in.includes(a.employeeId))
          .sort((a, b) => b.effectiveFrom - a.effectiveFrom);
      },
    },
    strictAttendancePolicy: { findUnique: async () => { calls.strict++; return strict; } },
  };
  const attendance: any = { isWorkingDay: async () => { calls.workDay++; return true; } };
  return { service: new AttendanceCronService(prisma, attendance), updates, calls };
}

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const old = new Date(Date.now() - 3 * 86_400_000); // checked in 3 days ago, never out
const shift = (name: string, startTime = '09:00', endTime = '18:00') => ({ name, startTime, endTime, breakMinutes: 30, minHours: 8, isNight: false });

describe('AttendanceCronService.handleAutoClockOut', () => {
  it('uses the assignment in force on the record date, with one query for all records', async () => {
    const date = day(old.toISOString().slice(0, 10));
    const { service, updates, calls } = setup(
      [
        { id: 'a1', orgId: 'o1', employeeId: 'e1', date, checkIn: old, checkOut: null, shift: null },
        { id: 'a2', orgId: 'o1', employeeId: 'e2', date, checkIn: old, checkOut: null, shift: null },
      ],
      [
        { employeeId: 'e1', effectiveFrom: day('2020-01-01'), effectiveTo: null, shift: shift('Old') },
        { employeeId: 'e1', effectiveFrom: new Date(date.getTime() - 86_400_000), effectiveTo: null, shift: shift('Current') },
        { employeeId: 'e1', effectiveFrom: new Date(date.getTime() + 86_400_000), effectiveTo: null, shift: shift('Future') },
        { employeeId: 'e2', effectiveFrom: day('2020-01-01'), effectiveTo: day('2020-12-31'), shift: shift('Expired') },
      ],
    );
    await service.handleAutoClockOut();
    expect(calls.assignments).toBe(1);
    const a1 = updates.find((u) => u.id === 'a1');
    const a2 = updates.find((u) => u.id === 'a2');
    expect(a1.note).toContain('(Current)');
    expect(a2.note).toContain('no shift assigned');
    expect(a2.checkOut.getTime() - old.getTime()).toBe(16 * 3_600_000);
  });

  it('skips the assignment query when every record carries its shift, and leaves fresh check-ins alone', async () => {
    const now = new Date();
    const { service, updates, calls } = setup(
      [{ id: 'a1', orgId: 'o1', employeeId: 'e1', date: day(now.toISOString().slice(0, 10)), checkIn: now, checkOut: null, shift: shift('Day') }],
      [],
    );
    await service.handleAutoClockOut();
    expect(calls.assignments).toBe(0);
    expect(updates).toHaveLength(0);
  });

  it('reads the strict policy and working day once per org/date, and applies the absent threshold', async () => {
    const date = day(old.toISOString().slice(0, 10));
    const recs = [1, 2, 3].map((i) => ({
      id: `a${i}`, orgId: 'o1', employeeId: `e${i}`, date,
      checkIn: old, checkOut: null, shift: null,
    }));
    // 16 h worked with no shift; absent threshold 20 h makes everyone ABSENT.
    const { service, updates, calls } = setup(recs, [], { enabled: true, absentThreshold: 20, halfDayThreshold: 24 });
    await service.handleAutoClockOut();
    expect(calls.strict).toBe(1);
    expect(calls.workDay).toBe(1);
    expect(updates.map((u) => u.status)).toEqual(['ABSENT', 'ABSENT', 'ABSENT']);
  });

  it('marks a forgotten clock-out for HR, and stops at the break when the person was on one', async () => {
    const date = day(old.toISOString().slice(0, 10));
    const { service, updates } = setup(
      [{ id: 'a1', orgId: 'o1', employeeId: 'e1', date, checkIn: old, checkOut: null, shift: null, pausedAt: new Date(+old + 3_600_000), breakSec: 0 }],
      [],
    );
    await service.handleAutoClockOut();
    expect(updates[0]).toMatchObject({ needsReview: true, pausedAt: null, totalMinutes: 60 });
    expect(+updates[0].checkOut).toBe(+old + 3_600_000);
  });

  it('never records an end before the start (someone who came in after the shift)', async () => {
    const late = new Date(old); late.setHours(20, 0, 0, 0);
    const { service, updates } = setup([{ id: 'a1', orgId: 'o1', employeeId: 'e1', date: day(late.toISOString().slice(0, 10)), checkIn: late, checkOut: null, shift: shift('Day') }], []);
    await service.handleAutoClockOut();
    expect(+updates[0].checkOut).toBe(+late);
    expect(updates[0].totalMinutes).toBe(0);
  });
});
