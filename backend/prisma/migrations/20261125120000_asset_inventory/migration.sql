-- Asset inventory (additive: new enum + three new tables, nothing existing is altered)
DO $$ BEGIN
  CREATE TYPE "AssetStatus" AS ENUM ('IN_STOCK', 'ASSIGNED', 'IN_REPAIR', 'RETIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "asset_categories" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "inventory_assets" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "tag_no" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serial_no" TEXT,
    "status" "AssetStatus" NOT NULL DEFAULT 'IN_STOCK',
    "condition" TEXT,
    "purchase_date" DATE,
    "warranty_until" DATE,
    "notes" TEXT,
    "details" JSONB NOT NULL DEFAULT '[]',
    "assigned_to_id" TEXT,
    "assigned_on" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "inventory_asset_events" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "employee_id" TEXT,
    "employee_name" TEXT,
    "event_date" DATE NOT NULL,
    "condition" TEXT,
    "remarks" TEXT,
    "from_status" TEXT,
    "to_status" TEXT,
    "meta" JSONB,
    "by_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_asset_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "asset_categories_org_id_name_key" ON "asset_categories"("org_id", "name");
CREATE INDEX IF NOT EXISTS "asset_categories_org_id_idx" ON "asset_categories"("org_id");
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_assets_org_id_tag_no_key" ON "inventory_assets"("org_id", "tag_no");
CREATE INDEX IF NOT EXISTS "inventory_assets_org_id_status_idx" ON "inventory_assets"("org_id", "status");
CREATE INDEX IF NOT EXISTS "inventory_assets_assigned_to_id_idx" ON "inventory_assets"("assigned_to_id");
CREATE INDEX IF NOT EXISTS "inventory_assets_category_id_idx" ON "inventory_assets"("category_id");
CREATE INDEX IF NOT EXISTS "inventory_asset_events_asset_id_idx" ON "inventory_asset_events"("asset_id");
CREATE INDEX IF NOT EXISTS "inventory_asset_events_employee_id_type_idx" ON "inventory_asset_events"("employee_id", "type");
CREATE INDEX IF NOT EXISTS "inventory_asset_events_org_id_idx" ON "inventory_asset_events"("org_id");

DO $$ BEGIN
  ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_assets" ADD CONSTRAINT "inventory_assets_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_assets" ADD CONSTRAINT "inventory_assets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "asset_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_assets" ADD CONSTRAINT "inventory_assets_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_asset_events" ADD CONSTRAINT "inventory_asset_events_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_asset_events" ADD CONSTRAINT "inventory_asset_events_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "inventory_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "inventory_asset_events" ADD CONSTRAINT "inventory_asset_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;