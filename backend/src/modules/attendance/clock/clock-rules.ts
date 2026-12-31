export type Permission = 'NONE' | 'CODE' | 'APPROVAL';
export type ClockRuleFields = { permission: Permission; photoIn: boolean; photoOut: boolean; pause: boolean; dayNote: boolean };
export type RuleRow = { scope: string; target: string; photoOffUntil?: Date | null } & { [K in keyof ClockRuleFields]?: string | boolean | null };

/** What applies when HR has set nothing: everybody takes a photo. */
export const DEFAULT_RULE: ClockRuleFields = { permission: 'NONE', photoIn: true, photoOut: true, pause: true, dayNote: false };

/** The rules for one person. The most precise setting wins, field by field: person, department, employment type, everyone.
 * `today` as the database stores dates; a pause of the photos counts up to and including its last day. */
export function resolveClockRule(rules: RuleRow[], person: { id: string; employmentType: string | null; departmentId: string | null }, today = new Date(new Date().toDateString())): ClockRuleFields {
  const find = (scope: string, target: string | null) => rules.find((r) => r.scope === scope && r.target === (target ?? '-'));
  const order = [find('PERSON', person.id), find('DEPARTMENT', person.departmentId), find('TYPE', person.employmentType), find('ORG', '')];
  const out: any = {};
  for (const field of Object.keys(DEFAULT_RULE) as (keyof ClockRuleFields)[]) {
    out[field] = order.map((r) => r?.[field]).find((v) => v !== undefined && v !== null) ?? DEFAULT_RULE[field];
  }
  const until = order[0]?.photoOffUntil;
  if (until && until >= today) out.photoIn = out.photoOut = false;
  return out;
}
