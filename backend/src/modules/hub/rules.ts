import { BadRequestException } from '@nestjs/common';

export type Poll = { question: string; options: string[] };
export function cleanPoll(p: any): Poll | null {
  if (!p) return null;
  const question = String(p.question ?? '').trim().slice(0, 200);
  if (!question) throw new BadRequestException('Write the question of the poll');
  const options = (Array.isArray(p.options) ? p.options : []).map((o: any) => String(o ?? '').trim().slice(0, 100)).filter(Boolean) as string[];
  if (options.length > 6) throw new BadRequestException('A poll can have up to six answers');
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length || options.length < 2) throw new BadRequestException('A poll needs at least two different answers');
  return { question, options };
}
/** The count only: who chose what is not shown to anybody. */
export function pollResult(p: Poll, votes: { employeeId: string; choice: number }[], me: string | null) {
  return { question: p.question, options: p.options.map((text, i) => ({ text, votes: votes.filter((v) => v.choice === i).length })), total: votes.length, mine: votes.find((v) => v.employeeId === me)?.choice ?? null };
}

/** May the person take this optional holiday? Returns what is in the way, or null. Dates as YYYY-MM-DD. */
export function optionalChoice(x: { optional: boolean; date: string; today: string; allowed: number; chosen: number; isWorkDay: boolean }): string | null {
  if (!x.optional) return 'This day is off for everybody';
  if (x.today >= x.date) return 'You can choose until the day before';
  if (!x.isWorkDay) return 'You are already off on that day';
  if (x.allowed < 1) return 'HR has not opened optional holidays yet';
  if (x.chosen >= x.allowed) return `You have already chosen ${x.allowed} this year. Give one back first`;
  return null;
}
