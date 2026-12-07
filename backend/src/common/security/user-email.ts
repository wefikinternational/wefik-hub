/**
 * Sign-in emails are matched without regard to upper/lower case.
 * New logins are stored in lower case; older ones may still have capitals, so lookups
 * try the exact address first and then a case-insensitive match (used only when it is unambiguous).
 */
export const normalizeEmail = (email: unknown) => String(email ?? '').trim().toLowerCase();

export async function findUserByEmail<T = any>(db: any, email: unknown, args: Record<string, any> = {}): Promise<T | null> {
  const raw = String(email ?? '').trim();
  if (!raw) return null;
  const exact = await db.user.findUnique({ where: { email: raw }, ...args });
  if (exact) return exact;
  const many = await db.user.findMany({ where: { email: { equals: raw, mode: 'insensitive' } }, take: 2, ...args });
  return many.length === 1 ? many[0] : null;
}

/** Is this address (in any case) already used by another login? */
export async function isEmailTaken(db: any, email: unknown, exceptUserId?: string) {
  const raw = String(email ?? '').trim();
  const found = await db.user.findFirst({
    where: { email: { equals: raw, mode: 'insensitive' }, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) },
    select: { id: true },
  });
  return !!found;
}
