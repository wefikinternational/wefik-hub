import { describe, expect, it } from '@jest/globals';
import { cleanPoll, optionalChoice, pollResult } from './rules';

describe('poll', () => {
  it('needs a question with 2 to 6 different answers', () => {
    expect(cleanPoll({ question: 'Lunch?', options: ['Pizza', ' Biryani ', ''] })).toEqual({ question: 'Lunch?', options: ['Pizza', 'Biryani'] });
    expect(() => cleanPoll({ question: 'Lunch?', options: ['Pizza', 'pizza'] })).toThrow('two different');
    expect(() => cleanPoll({ question: ' ', options: ['a', 'b'] })).toThrow('question');
    expect(() => cleanPoll({ question: 'x', options: ['1', '2', '3', '4', '5', '6', '7'] })).toThrow('six');
    expect(cleanPoll(null)).toBeNull();
  });
  it('counts answers without saying whose they are', () => {
    const r = pollResult({ question: 'Lunch?', options: ['Pizza', 'Biryani'] }, [{ employeeId: 'a', choice: 1 }, { employeeId: 'b', choice: 1 }, { employeeId: 'c', choice: 0 }], 'a');
    expect(r).toEqual({ question: 'Lunch?', options: [{ text: 'Pizza', votes: 1 }, { text: 'Biryani', votes: 2 }], total: 3, mine: 1 });
    expect(JSON.stringify(r)).not.toContain('"b"');
  });
});

describe('optionalChoice', () => {
  const base = { optional: true, date: '2027-03-22', today: '2027-01-10', allowed: 2, chosen: 0, isWorkDay: true };
  it('is possible while some are left, until the day before', () => {
    expect(optionalChoice(base)).toBeNull();
    expect(optionalChoice({ ...base, today: '2027-03-21' })).toBeNull();
    expect(optionalChoice({ ...base, today: '2027-03-22' })).toMatch('day before');
    expect(optionalChoice({ ...base, chosen: 2 })).toMatch('2');
    expect(optionalChoice({ ...base, allowed: 0 })).toMatch('HR');
  });
  it('makes no sense for a normal holiday or a day that is off anyway', () => {
    expect(optionalChoice({ ...base, optional: false })).toMatch('everybody');
    expect(optionalChoice({ ...base, isWorkDay: false })).toMatch('already');
  });
});
