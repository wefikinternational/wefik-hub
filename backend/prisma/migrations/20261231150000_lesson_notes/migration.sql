-- A learner's own notes on a lesson.
CREATE TABLE "lms_lesson_notes" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_lesson_notes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "lms_lesson_notes_employee_id_lesson_id_key" ON "lms_lesson_notes"("employee_id", "lesson_id");
CREATE INDEX "lms_lesson_notes_lesson_id_idx" ON "lms_lesson_notes"("lesson_id");
ALTER TABLE "lms_lesson_notes" ADD CONSTRAINT "lms_lesson_notes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lms_lesson_notes" ADD CONSTRAINT "lms_lesson_notes_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lms_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
