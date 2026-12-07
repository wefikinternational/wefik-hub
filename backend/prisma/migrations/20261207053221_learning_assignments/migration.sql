-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('SUBMITTED', 'PASSED', 'NEEDS_REVISION');

-- AlterEnum
ALTER TYPE "LessonCompletionRule" ADD VALUE 'TRAINER_GRADED';

-- AlterEnum
ALTER TYPE "LessonType" ADD VALUE 'ASSIGNMENT';

-- AlterTable
ALTER TABLE "lms_lessons" ADD COLUMN     "max_score" INTEGER,
ADD COLUMN     "pass_score" INTEGER;

-- CreateTable
CREATE TABLE "lms_assignment_submissions" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "text" TEXT,
    "url" TEXT,
    "file_key" TEXT,
    "file_name" TEXT,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "score" INTEGER,
    "feedback" TEXT,
    "graded_by_id" TEXT,
    "graded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_assignment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lms_assignment_submissions_org_id_status_idx" ON "lms_assignment_submissions"("org_id", "status");

-- CreateIndex
CREATE INDEX "lms_assignment_submissions_lesson_id_idx" ON "lms_assignment_submissions"("lesson_id");

-- CreateIndex
CREATE UNIQUE INDEX "lms_assignment_submissions_enrollment_id_lesson_id_attempt_key" ON "lms_assignment_submissions"("enrollment_id", "lesson_id", "attempt");

-- AddForeignKey
ALTER TABLE "lms_assignment_submissions" ADD CONSTRAINT "lms_assignment_submissions_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_assignment_submissions" ADD CONSTRAINT "lms_assignment_submissions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "lms_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_assignment_submissions" ADD CONSTRAINT "lms_assignment_submissions_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lms_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
