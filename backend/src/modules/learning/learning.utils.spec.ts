import { describe, it, expect } from '@jest/globals';
import { learningWeek, bestScoreAverages, buildAttemptQuestions, lessonScores, normalizeLesson } from './learning.utils';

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

describe('buildAttemptQuestions', () => {
  const q = (id: string, opts = ['a', 'b', 'c']) => ({
    id, type: 'MCQ_SINGLE', text: id, options: opts.map((o) => ({ id: o, text: o })), correct: [opts[0]], points: 1, explanation: null,
  });
  const bank = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => q(`${prefix}${i}`));
  const reverse = <T>(a: T[]) => [...a].reverse();

  it('adds N random questions from each bank to the fixed ones', () => {
    const { snapshot, questionOrder } = buildAttemptQuestions([q('f1')], [{ count: 2, questions: bank('a', 5) }, { count: 1, questions: bank('b', 3) }], false);
    expect(snapshot).toHaveLength(4);
    expect(snapshot[0].id).toBe('f1');
    expect(new Set(snapshot.map((s) => s.id)).size).toBe(4);
    expect(questionOrder.map((o) => o.id)).toEqual(snapshot.map((s) => s.id));
  });

  it('takes the whole bank when it has fewer questions than asked', () => {
    expect(buildAttemptQuestions([], [{ count: 10, questions: bank('a', 3) }], false).snapshot).toHaveLength(3);
  });

  it('never repeats a question', () => {
    const shared = bank('s', 2);
    const { snapshot } = buildAttemptQuestions([shared[0]], [{ count: 2, questions: shared }], false);
    expect(snapshot.map((s) => s.id).sort()).toEqual(['s0', 's1']);
  });

  it('shuffles questions and options (not True/False) when asked', () => {
    const tf = { ...q('tf', ['true', 'false']), type: 'TRUE_FALSE' };
    const { questionOrder } = buildAttemptQuestions([q('x'), tf], [], true, reverse);
    expect(questionOrder.map((o) => o.id)).toEqual(['tf', 'x']);
    expect(questionOrder[1].options).toEqual(['c', 'b', 'a']);
    expect(questionOrder[0].options).toEqual(['true', 'false']);
  });

  it('copies the questions so later edits do not change the attempt', () => {
    const src = q('f1');
    const { snapshot } = buildAttemptQuestions([src], [], false);
    src.text = 'changed';
    expect(snapshot[0].text).toBe('f1');
    expect(snapshot[0].correct).toEqual(['a']);
  });
});

describe('learningWeek', () => {
  const at = (d: string) => new Date(`${d}T06:00:00Z`);
  const thursday = at('2026-12-31');
  it('shows Monday to Sunday and counts what was finished this week', () => {
    const w = learningWeek([at('2026-12-28'), at('2026-12-28'), at('2026-12-31'), at('2026-12-25')], thursday);
    expect(w.days.map((d) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(w.days.map((d) => d.active)).toEqual([true, false, false, true, false, false, false]);
    expect(w.finished).toBe(3);
  });
  it('a quiet weekend or a day that is still going does not break the run', () => {
    expect(learningWeek([at('2026-12-25'), at('2026-12-28'), at('2026-12-29'), at('2026-12-30')], thursday).run).toBe(4);
    expect(learningWeek([at('2026-12-28')], thursday).run).toBe(0);
  });
  it('uses the Indian day, not the UTC day', () => {
    expect(learningWeek([new Date('2026-12-30T20:00:00Z')], thursday).days[3].active).toBe(true);
  });
});
