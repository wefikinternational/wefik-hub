-- WEFIK's own numbers for people and equipment: WFK-EMP-26-00001 and WFK-AST-00001.

CREATE TABLE IF NOT EXISTS "employee_code_counters" (
    "org_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL,
    CONSTRAINT "employee_code_counters_pkey" PRIMARY KEY ("org_id", "year"),
    CONSTRAINT "employee_code_counters_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Everyone already in the system gets a WEFIK code, in the order they were added.
WITH numbered AS (
    SELECT "id",
           EXTRACT(YEAR FROM "created_at")::int AS y,
           ROW_NUMBER() OVER (PARTITION BY "org_id", EXTRACT(YEAR FROM "created_at") ORDER BY "created_at", "id") AS n
    FROM "employees"
)
UPDATE "employees" e
SET "employee_code" = 'WFK-EMP-' || LPAD((m.y % 100)::text, 2, '0') || '-' || LPAD(m.n::text, 5, '0')
FROM numbered m WHERE m."id" = e."id";

INSERT INTO "employee_code_counters" ("org_id", "year", "last")
SELECT "org_id", EXTRACT(YEAR FROM "created_at")::int, COUNT(*) FROM "employees" GROUP BY 1, 2
ON CONFLICT ("org_id", "year") DO UPDATE SET "last" = GREATEST("employee_code_counters"."last", EXCLUDED."last");

-- Equipment tags keep their number: AST-0007 becomes WFK-AST-00007.
UPDATE "inventory_assets" SET "tag_no" = 'WFK-AST-' || LPAD(SUBSTRING("tag_no" FROM 5), 5, '0') WHERE "tag_no" ~ '^AST-[0-9]+$';

-- The old prefix setting is no longer used.
UPDATE "organizations" SET "settings" = ("settings"::jsonb - 'employeeCodePrefix') WHERE "settings"::jsonb ? 'employeeCodePrefix';
