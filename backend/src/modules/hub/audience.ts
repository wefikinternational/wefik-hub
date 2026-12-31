import { BadRequestException } from '@nestjs/common';

export type Audience = { kind: 'ALL' | 'TYPE' | 'DEPARTMENT' | 'PERSON'; targets: string[] };
export type Someone = { id: string; employmentType: string | null; departmentId: string | null } | null;

/** Who a notice, an event or a company vault item is for. Nothing set (older notices) means everybody. */
export function inAudience(a: Audience | null | undefined, who: Someone): boolean {
  if (!a || a.kind === 'ALL') return true;
  if (!who) return false;
  const mine = { TYPE: who.employmentType, DEPARTMENT: who.departmentId, PERSON: who.id }[a.kind];
  return !!mine && Array.isArray(a.targets) && a.targets.includes(mine);
}

export function cleanAudience(a: any): Audience {
  if (!a || a.kind === 'ALL') return { kind: 'ALL', targets: [] };
  if (!['TYPE', 'DEPARTMENT', 'PERSON'].includes(a.kind)) throw new BadRequestException('Choose who it is for');
  const targets = [...new Set((Array.isArray(a.targets) ? a.targets : []).filter((t: any) => typeof t === 'string' && t && t.length <= 60))].slice(0, 500) as string[];
  if (!targets.length) throw new BadRequestException('Choose at least one person or group');
  return { kind: a.kind, targets };
}

/** The same as a Prisma filter on employees. */
export const audienceWhere = (a: Audience | null | undefined): any =>
  !a || a.kind === 'ALL' ? {} : a.kind === 'TYPE' ? { employmentType: { in: a.targets } } : a.kind === 'DEPARTMENT' ? { departmentId: { in: a.targets } } : { id: { in: a.targets } };

const TYPES: Record<string, string> = { INTERN: 'Interns', TRAINEE: 'Trainees', PROBATION: 'People on probation', CONTRACT: 'Contract staff', PART_TIME: 'Part-time staff', CONSULTANT: 'Consultants', FULL_TIME: 'Full-time staff' };
/** "Interns, Trainees", "Sales", "3 people": for HR's lists. */
export function audienceText(a: Audience | null | undefined, names: Map<string, string>): string {
  if (!a || a.kind === 'ALL') return 'Everyone';
  if (a.kind === 'PERSON') return a.targets.length === 1 ? names.get(a.targets[0]) ?? 'One person' : `${a.targets.length} people`;
  return a.targets.map((t) => (a.kind === 'TYPE' ? TYPES[t] ?? t : names.get(t) ?? 'A department')).join(', ');
}
