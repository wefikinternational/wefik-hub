-- Clocking in from a phone: pauses, photos, who needs permission to start, and alerts.
-- AlterTable
ALTER TABLE "attendance" ADD COLUMN     "break_sec" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "check_in_photo" TEXT,
ADD COLUMN     "check_out_photo" TEXT,
ADD COLUMN     "day_note" TEXT,
ADD COLUMN     "needs_review" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paused_at" TIMESTAMP(3),
ADD COLUMN     "reminded_at" TIMESTAMP(3),
ADD COLUMN     "worked_sec" INTEGER;

-- CreateTable
CREATE TABLE "clock_rules" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "target" TEXT NOT NULL DEFAULT '',
    "permission" TEXT,
    "photo_in" BOOLEAN,
    "photo_out" BOOLEAN,
    "pause" BOOLEAN,
    "day_note" BOOLEAN,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clock_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clock_permits" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "code_hash" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clock_permits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "server_keys" (
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "server_keys_pkey" PRIMARY KEY ("name")
);

-- CreateIndex
CREATE UNIQUE INDEX "clock_rules_org_id_scope_target_key" ON "clock_rules"("org_id", "scope", "target");

-- CreateIndex
CREATE INDEX "clock_permits_org_id_date_status_idx" ON "clock_permits"("org_id", "date", "status");

-- CreateIndex
CREATE INDEX "clock_permits_employee_id_date_idx" ON "clock_permits"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- AddForeignKey
ALTER TABLE "clock_rules" ADD CONSTRAINT "clock_rules_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clock_permits" ADD CONSTRAINT "clock_permits_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

