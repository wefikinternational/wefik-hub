import { BadRequestException, NotFoundException } from '@nestjs/common';

/**
 * Tenant checks for ids that arrive from the client. Every employee / policy /
 * shift id taken from a URL or body must belong to the caller's organization
 * before it is read or written. Missing and foreign ids get the same 404, so the
 * answer does not reveal whether an id exists in another organization.
 */
type Db = { employee: any; leavePolicy?: any; shiftMaster?: any };

const clean = (ids: (string | null | undefined)[]) =>
  [...new Set(ids.filter((x): x is string => typeof x === 'string' && x.length > 0))];

export async function assertEmployeesInOrg(
  prisma: Db,
  orgId: string,
  ids: (string | null | undefined)[],
): Promise<void> {
  if (!orgId) throw new BadRequestException('No organization');
  const list = clean(ids);
  if (!list.length) return;
  const found = await prisma.employee.count({ where: { id: { in: list }, orgId } });
  if (found !== list.length) throw new NotFoundException('Employee not found');
}

/** Resolve an employee by id, user id or (personal) email, inside one organization only. */
export async function findEmployeeInOrg(
  prisma: Db,
  orgId: string,
  idOrEmail: string,
  select: Record<string, boolean> = { id: true, orgId: true },
) {
  if (!orgId) throw new BadRequestException('No organization');
  if (!idOrEmail) return null;
  return prisma.employee.findFirst({
    where: {
      orgId,
      OR: [
        { id: idOrEmail },
        { userId: idOrEmail },
        { email: { equals: idOrEmail, mode: 'insensitive' } },
        { personalEmail: { equals: idOrEmail, mode: 'insensitive' } },
      ],
    },
    select,
  });
}

export async function assertLeavePoliciesInOrg(prisma: Db, orgId: string, ids: (string | null | undefined)[]) {
  const list = clean(ids);
  if (!list.length) return;
  const found = await prisma.leavePolicy!.count({ where: { id: { in: list }, orgId } });
  if (found !== list.length) throw new NotFoundException('Leave policy not found');
}

export async function assertShiftsInOrg(prisma: Db, orgId: string, ids: (string | null | undefined)[]) {
  const list = clean(ids);
  if (!list.length) return;
  const found = await prisma.shiftMaster!.count({ where: { id: { in: list }, orgId } });
  if (found !== list.length) throw new NotFoundException('Shift not found');
}

/** HR-side roles that may act on other employees of their own organization. */
export const isHrSide = (user: any) =>
  !!user && (user.isApiKey || ['SUPER_ADMIN', 'ORG_ADMIN', 'HR_MANAGER'].includes(user.role));
