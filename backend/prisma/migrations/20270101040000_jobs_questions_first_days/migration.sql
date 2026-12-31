-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "first_days_at" TIMESTAMP(3),
ADD COLUMN     "ref_code" TEXT;

-- CreateTable
CREATE TABLE "job_rewards" (
    "org_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_rewards_pkey" PRIMARY KEY ("org_id","slug")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "job_slug" TEXT,
    "job_title" TEXT NOT NULL,
    "first_name" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'new',
    "amount" INTEGER,
    "hired_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "paid_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_questions" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "last_from_hr" BOOLEAN NOT NULL DEFAULT false,
    "person_seen_at" TIMESTAMP(3),
    "hr_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_messages" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "from_hr" BOOLEAN NOT NULL,
    "name" TEXT NOT NULL,
    "box" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboard_steps" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT,
    "link" TEXT,
    "who" TEXT NOT NULL DEFAULT 'PERSON',
    "day" INTEGER NOT NULL DEFAULT 0,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "onboard_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboard_items" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT,
    "link" TEXT,
    "who" TEXT NOT NULL,
    "due_on" DATE NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "done_at" TIMESTAMP(3),

    CONSTRAINT "onboard_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "referrals_org_id_employee_id_idx" ON "referrals"("org_id", "employee_id");

-- CreateIndex
CREATE INDEX "hr_questions_org_id_status_last_at_idx" ON "hr_questions"("org_id", "status", "last_at" DESC);

-- CreateIndex
CREATE INDEX "hr_messages_question_id_at_idx" ON "hr_messages"("question_id", "at");

-- CreateIndex
CREATE INDEX "onboard_steps_org_id_sort_idx" ON "onboard_steps"("org_id", "sort");

-- CreateIndex
CREATE INDEX "onboard_items_org_id_employee_id_idx" ON "onboard_items"("org_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_ref_code_key" ON "employees"("ref_code");

-- AddForeignKey
ALTER TABLE "job_rewards" ADD CONSTRAINT "job_rewards_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_questions" ADD CONSTRAINT "hr_questions_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_questions" ADD CONSTRAINT "hr_questions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_messages" ADD CONSTRAINT "hr_messages_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "hr_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboard_steps" ADD CONSTRAINT "onboard_steps_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboard_items" ADD CONSTRAINT "onboard_items_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboard_items" ADD CONSTRAINT "onboard_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

