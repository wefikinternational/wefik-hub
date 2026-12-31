/** WEFIK's own numbering, the same style as its documents (WFK-CRS-26-00001). */
export const EMPLOYEE_CODE = /^WFK-EMP-\d{2}-\d{5,}$/;

export const formatEmployeeCode = (year: number, serial: number) =>
  `WFK-EMP-${String(year % 100).padStart(2, '0')}-${String(serial).padStart(5, '0')}`;

type Db = { $queryRaw: (q: TemplateStringsArray, ...v: any[]) => Promise<any> };

/**
 * The next employee code of a company, e.g. WFK-EMP-26-00001. The year is the one the person is added in.
 * The counter only moves forward and is raised in one step, so two people never get the same code and the code
 * of someone who was deleted is never given to somebody else.
 */
export async function nextEmployeeCode(db: Db, orgId: string, now = new Date()): Promise<string> {
  const year = now.getFullYear();
  for (;;) {
    const rows = await db.$queryRaw`
      INSERT INTO "employee_code_counters" ("org_id", "year", "last") VALUES (${orgId}, ${year}, 1)
      ON CONFLICT ("org_id", "year") DO UPDATE SET "last" = "employee_code_counters"."last" + 1
      RETURNING "last"`;
    const code = formatEmployeeCode(year, Number(rows[0].last));
    // An imported file may have brought this code already.
    const taken = await db.$queryRaw`SELECT 1 AS x FROM "employees" WHERE "org_id" = ${orgId} AND "employee_code" = ${code}`;
    if (!taken.length) return code;
  }
}
