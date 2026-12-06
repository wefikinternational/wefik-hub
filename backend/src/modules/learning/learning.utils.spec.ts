import { describe, it, expect } from '@jest/globals';
import { bestScoreAverages } from './learning.utils';

const row = (employeeId: string, best: number | null) => ({ employeeId, _max: { scorePct: best } });

describe('bestScoreAverages', () => {
  it('uses one best score per quiz (a failed first try does not count)', () => {
    // e1 failed quiz A (0) then passed (100): groupBy gives max 100 for that pair.
    const r = bestScoreAverages([row('e1', 100), row('e1', 60), row('e2', 80)]);
    expect(r.byEmployee.get('e1')).toBe(80);
    expect(r.byEmployee.get('e2')).toBe(80);
    expect(r.overall).toBe(80);
  });
  it('is null when nothing was submitted, and skips null scores', () => {
    expect(bestScoreAverages([]).overall).toBeNull();
    const r = bestScoreAverages([row('e1', null)]);
    expect(r.overall).toBeNull();
    expect(r.byEmployee.has('e1')).toBe(false);
  });
});
