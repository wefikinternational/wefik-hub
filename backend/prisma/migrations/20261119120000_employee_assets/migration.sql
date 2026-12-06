-- Company assets issued to employees (additive: one new table, nothing existing is altered)
CREATE TABLE IF NOT EXISTS "employee_assets" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serial_no" TEXT,
    "issued_on" DATE,
    "returned_on" DATE,
    "condition" TEXT,
    "remarks" TEXT,
    "details" JSONB NOT NULL DEFAULT '[]',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_assets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "employee_assets_org_id_idx" ON "employee_assets"("org_id");
CREATE INDEX IF NOT EXISTS "employee_assets_employee_id_idx" ON "employee_assets"("employee_id");

DO $$ BEGIN
  ALTER TABLE "employee_assets" ADD CONSTRAINT "employee_assets_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "employee_assets" ADD CONSTRAINT "employee_assets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;