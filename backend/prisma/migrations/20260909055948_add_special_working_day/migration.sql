-- CreateTable
CREATE TABLE "work_policies" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "preset" TEXT NOT NULL DEFAULT 'FIVE_DAY',
    "working_days" TEXT[] DEFAULT ARRAY['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']::TEXT[],
    "weekend_type" TEXT NOT NULL DEFAULT 'SATURDAY_SUNDAY',
    "off_saturdays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "special_working_days" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "special_working_days_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_policies_org_id_key" ON "work_policies"("org_id");

-- CreateIndex
CREATE INDEX "special_working_days_org_id_idx" ON "special_working_days"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "special_working_days_org_id_date_key" ON "special_working_days"("org_id", "date");

-- AddForeignKey
ALTER TABLE "work_policies" ADD CONSTRAINT "work_policies_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "special_working_days" ADD CONSTRAINT "special_working_days_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
