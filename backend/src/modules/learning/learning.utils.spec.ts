import { describe, it, expect } from '@jest/globals';
import { bestScoreAverages, lessonScores, normalizeLesson } from './learning.utils';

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

describe('assignments', () => {
  it('need instructions and are always trainer graded', () => {
    expect(() => normalizeLesson({ type: 'ASSIGNMENT' as any, content: ' ' })).toThrow();
    expect(normalizeLesson({ type: 'ASSIGNMENT' as any, content: 'Write a report', completionRule: 'ACKNOWLEDGED' as any }).completionRule).toBe('TRAINER_GRADED');
    expect(() => normalizeLesson({ type: 'TEXT' as any, content: 'x', completionRule: 'TRAINER_GRADED' as any })).toThrow();
  });

  it('check the score settings', () => {
    expect(lessonScores('TEXT' as any, 10, 5)).toEqual({ maxScore: null, passScore: null });
    expect(lessonScores('ASSIGNMENT' as any, 10, 6)).toEqual({ maxScore: 10, passScore: 6 });
    expect(lessonScores('ASSIGNMENT' as any, null, null)).toEqual({ maxScore: null, passScore: null });
    expect(() => lessonScores('ASSIGNMENT' as any, null, 5)).toThrow();
    expect(() => lessonScores('ASSIGNMENT' as any, 10, 11)).toThrow();
  });
});
