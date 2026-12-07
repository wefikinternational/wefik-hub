import { describe, it, expect } from '@jest/globals';
import { ActivityEvent, mergeActivity } from './learning-activity.service';

const ev = (min: number, type: any = 'LESSON_OPENED'): ActivityEvent => ({
  at: new Date(Date.UTC(2026, 11, 7, 10, min)), type, item: null, detail: null, enrollmentId: 'e',
  employee: { id: 'p', name: 'P', code: null }, course: { id: 'c', title: 'C' },
});

describe('mergeActivity', () => {
  it('merges sources newest first and cuts at the limit', () => {
    const { events, nextBefore } = mergeActivity([[ev(5), ev(1)], [ev(4), ev(3)], [ev(2)]], 3);
    expect(events.map((e) => e.at.getUTCMinutes())).toEqual([5, 4, 3]);
    expect(nextBefore).toBe(ev(3).at.toISOString());
  });

  it('has no next page when every source returned less than the limit', () => {
    const { events, nextBefore } = mergeActivity([[ev(2)], [ev(1)]], 5);
    expect(events).toHaveLength(2);
    expect(nextBefore).toBeNull();
  });

  it('offers a next page when one source was capped even if the merge fits', () => {
    expect(mergeActivity([[ev(3), ev(2)], []], 2).nextBefore).toBe(new Date(ev(2).at.getTime() + 1).toISOString()); // the capped source may hold more at 10:02
  });

  it('never splits events that share a timestamp across pages', () => {
    const { events, nextBefore } = mergeActivity([[ev(5), ev(4, 'LESSON_COMPLETED')], [ev(4, 'ASSIGNMENT_GRADED')]], 2);
    expect(events.map((e) => e.type)).toEqual(['LESSON_OPENED']);
    expect(nextBefore).toBe(new Date(ev(4).at.getTime() + 1).toISOString());
  });

  it('moves on when a whole page has one timestamp', () => {
    const { events, nextBefore } = mergeActivity([[ev(4), ev(4)], [ev(4)]], 2);
    expect(events).toHaveLength(2);
    expect(nextBefore).toBe(ev(4).at.toISOString());
  });
});
