-- AlterTable
ALTER TABLE "lms_enrollments" ADD COLUMN     "due_soon_reminded_at" TIMESTAMP(3),
ADD COLUMN     "last_overdue_remind_at" TIMESTAMP(3),
ADD COLUMN     "overdue_reminders" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reminder_due_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "lms_enrollments_status_due_at_idx" ON "lms_enrollments"("status", "due_at");
