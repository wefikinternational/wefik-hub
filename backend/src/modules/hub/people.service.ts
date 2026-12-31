import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Audience, audienceWhere, cleanAudience, Someone } from './audience';

export const PERSON = { id: true, firstName: true, lastName: true, profilePhoto: true } as const;
export const isHr = (u: any) => ['ORG_ADMIN', 'HR_MANAGER'].includes(u?.role);
export const WORKING = { status: { in: ['ACTIVE', 'ON_NOTICE', 'ON_LEAVE'] as any } };

export function httpLink(v: any): string | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  try { const u = new URL(s); if (['https:', 'http:'].includes(u.protocol) && s.length <= 1000) return u.href; } catch { /* below */ }
  throw new BadRequestException('The link must start with https://');
}
export const text = (v: any, max: number): string | null => { const s = String(v ?? '').trim(); if (s.length > max) throw new BadRequestException(`Keep the text under ${max} characters`); return s || null; };
/** YYYY-MM-DD, or null when empty. */
export function day(v: any): Date | null {
  if (!v) return null;
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(v)) || Number.isNaN(+d)) throw new BadRequestException('The date is not right');
  return d;
}

/** Who somebody is, who an audience is made of, and telling them. */
@Injectable()
export class PeopleService {
  constructor(private prisma: PrismaService, private notifications: NotificationsService) {}

  async me(user: any): Promise<Someone> {
    return user?.employeeId ? this.prisma.employee.findFirst({ where: { id: user.employeeId, orgId: user.orgId, ...WORKING }, select: { id: true, employmentType: true, departmentId: true } }) : null;
  }

  /** Cleaned, and every person and department belongs to this company. */
  async audience(orgId: string, raw: any): Promise<Audience> {
    const a = cleanAudience(raw);
    if (a.kind === 'PERSON' || a.kind === 'DEPARTMENT') {
      const where = { orgId, id: { in: a.targets } };
      const n = a.kind === 'PERSON' ? await this.prisma.employee.count({ where }) : await this.prisma.department.count({ where });
      if (n !== a.targets.length) throw new BadRequestException('Somebody or a department you chose no longer exists');
    }
    return a;
  }
  of(orgId: string, a: any) {
    return this.prisma.employee.findMany({ where: { orgId, ...WORKING, ...audienceWhere(a) }, select: { ...PERSON, personalEmail: true, user: { select: { id: true, email: true, emailPreferences: true } } }, orderBy: { firstName: 'asc' } });
  }
  async names(orgId: string, list: (Audience | null)[]): Promise<Map<string, string>> {
    const pick = (k: string) => [...new Set(list.filter((a) => a?.kind === k).flatMap((a) => a!.targets))];
    const [e, d] = await Promise.all([
      this.prisma.employee.findMany({ where: { orgId, id: { in: pick('PERSON') } }, select: { id: true, firstName: true, lastName: true } }),
      this.prisma.department.findMany({ where: { orgId, id: { in: pick('DEPARTMENT') } }, select: { id: true, name: true } }),
    ]);
    return new Map([...e.map((x) => [x.id, `${x.firstName} ${x.lastName ?? ''}`.trim()] as const), ...d.map((x) => [x.id, x.name] as const)]);
  }
  /** One failed alert must not stop the others. */
  async tell(orgId: string, userIds: (string | undefined | null)[], n: { title: string; message: string; type: string; link: string; ask?: boolean }, except?: string) {
    for (const recipientId of new Set(userIds)) if (recipientId && recipientId !== except) await this.notifications.createNotification({ orgId, recipientId, ...n }).catch(() => null);
  }
  async hrUserIds(orgId: string) { return (await this.prisma.user.findMany({ where: { orgId, role: { in: ['ORG_ADMIN', 'HR_MANAGER'] }, active: true }, select: { id: true } })).map((u) => u.id); }
}
