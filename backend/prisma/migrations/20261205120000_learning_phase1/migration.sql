-- Learning / LMS phase 1 (additive: new enums + new tables, nothing existing is altered)
DO $$ BEGIN CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LessonType" AS ENUM ('YOUTUBE', 'DRIVE', 'UDEMY', 'EXTERNAL_LINK', 'TEXT', 'FILE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LessonCompletionRule" AS ENUM ('VIDEO_WATCHED_90', 'OPENED', 'ACKNOWLEDGED', 'SELF_REPORT_WITH_PROOF'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LearningTargetType" AS ENUM ('ALL', 'DEPARTMENT', 'DESIGNATION', 'LEVEL', 'EMPLOYEE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EnrollmentSource" AS ENUM ('RULE', 'MANUAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "EnrollmentStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'REVOKED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LessonProgressStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'PENDING_APPROVAL', 'COMPLETED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "QuestionType" AS ENUM ('MCQ_SINGLE', 'MCQ_MULTI', 'TRUE_FALSE', 'SHORT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "QuizUnlockMode" AS ENUM ('AUTO_AFTER_PREREQS', 'MANUAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "QuizAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "lms_courses" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "thumbnail_url" TEXT,
    "category" TEXT,
    "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
    "estimated_minutes" INTEGER,
    "sequential" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_courses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_course_modules" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_course_modules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_lessons" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "module_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "LessonType" NOT NULL,
    "url" TEXT,
    "provider_id" TEXT,
    "content" TEXT,
    "duration_sec" INTEGER,
    "completion_rule" "LessonCompletionRule" NOT NULL DEFAULT 'OPENED',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_lessons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_learning_paths" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_learning_paths_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_learning_path_courses" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "path_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "lms_learning_path_courses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_assignment_rules" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT,
    "target_type" "LearningTargetType" NOT NULL,
    "target_id" TEXT,
    "course_id" TEXT,
    "path_id" TEXT,
    "mandatory" BOOLEAN NOT NULL DEFAULT true,
    "due_in_days" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_assignment_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_enrollments" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "source" "EnrollmentSource" NOT NULL,
    "rule_id" TEXT,
    "assigned_by_id" TEXT,
    "mandatory" BOOLEAN NOT NULL DEFAULT true,
    "due_at" TIMESTAMP(3),
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "progress_pct" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_lesson_progress" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "watched_segments" JSONB NOT NULL DEFAULT '[]',
    "last_position_sec" INTEGER NOT NULL DEFAULT 0,
    "status" "LessonProgressStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "opened_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "proof_file_key" TEXT,
    "proof_url" TEXT,
    "proof_note" TEXT,
    "approved_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_lesson_progress_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_quizzes" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "lesson_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "pass_mark" INTEGER NOT NULL DEFAULT 60,
    "time_limit_sec" INTEGER,
    "max_attempts" INTEGER,
    "shuffle" BOOLEAN NOT NULL DEFAULT false,
    "unlock_mode" "QuizUnlockMode" NOT NULL DEFAULT 'AUTO_AFTER_PREREQS',
    "required" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_quizzes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_questions" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "correct" JSONB NOT NULL DEFAULT '[]',
    "points" INTEGER NOT NULL DEFAULT 1,
    "explanation" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_quiz_attempts" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attempt_no" INTEGER NOT NULL,
    "status" "QuizAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "submitted_at" TIMESTAMP(3),
    "question_order" JSONB NOT NULL DEFAULT '[]',
    "answers" JSONB NOT NULL DEFAULT '{}',
    "score" INTEGER,
    "max_score" INTEGER,
    "score_pct" INTEGER,
    "passed" BOOLEAN,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "lms_quiz_attempts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_quiz_unlocks" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "unlocked_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lms_quiz_unlocks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lms_handoff_codes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "lms_handoff_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "lms_courses_org_id_status_idx" ON "lms_courses"("org_id", "status");
CREATE INDEX IF NOT EXISTS "lms_course_modules_course_id_idx" ON "lms_course_modules"("course_id");
CREATE INDEX IF NOT EXISTS "lms_course_modules_org_id_idx" ON "lms_course_modules"("org_id");
CREATE INDEX IF NOT EXISTS "lms_lessons_course_id_idx" ON "lms_lessons"("course_id");
CREATE INDEX IF NOT EXISTS "lms_lessons_module_id_idx" ON "lms_lessons"("module_id");
CREATE INDEX IF NOT EXISTS "lms_lessons_org_id_idx" ON "lms_lessons"("org_id");
CREATE INDEX IF NOT EXISTS "lms_learning_paths_org_id_idx" ON "lms_learning_paths"("org_id");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_learning_path_courses_path_id_course_id_key" ON "lms_learning_path_courses"("path_id", "course_id");
CREATE INDEX IF NOT EXISTS "lms_learning_path_courses_course_id_idx" ON "lms_learning_path_courses"("course_id");
CREATE INDEX IF NOT EXISTS "lms_assignment_rules_org_id_active_idx" ON "lms_assignment_rules"("org_id", "active");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_enrollments_employee_id_course_id_key" ON "lms_enrollments"("employee_id", "course_id");
CREATE INDEX IF NOT EXISTS "lms_enrollments_org_id_status_idx" ON "lms_enrollments"("org_id", "status");
CREATE INDEX IF NOT EXISTS "lms_enrollments_course_id_idx" ON "lms_enrollments"("course_id");
CREATE INDEX IF NOT EXISTS "lms_enrollments_rule_id_idx" ON "lms_enrollments"("rule_id");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_lesson_progress_enrollment_id_lesson_id_key" ON "lms_lesson_progress"("enrollment_id", "lesson_id");
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_org_id_status_idx" ON "lms_lesson_progress"("org_id", "status");
CREATE INDEX IF NOT EXISTS "lms_lesson_progress_lesson_id_idx" ON "lms_lesson_progress"("lesson_id");
CREATE INDEX IF NOT EXISTS "lms_quizzes_course_id_idx" ON "lms_quizzes"("course_id");
CREATE INDEX IF NOT EXISTS "lms_quizzes_org_id_idx" ON "lms_quizzes"("org_id");
CREATE INDEX IF NOT EXISTS "lms_questions_quiz_id_idx" ON "lms_questions"("quiz_id");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_quiz_attempts_quiz_id_enrollment_id_attempt_no_key" ON "lms_quiz_attempts"("quiz_id", "enrollment_id", "attempt_no");
CREATE INDEX IF NOT EXISTS "lms_quiz_attempts_org_id_idx" ON "lms_quiz_attempts"("org_id");
CREATE INDEX IF NOT EXISTS "lms_quiz_attempts_enrollment_id_idx" ON "lms_quiz_attempts"("enrollment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_quiz_unlocks_quiz_id_enrollment_id_key" ON "lms_quiz_unlocks"("quiz_id", "enrollment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "lms_handoff_codes_code_hash_key" ON "lms_handoff_codes"("code_hash");
CREATE INDEX IF NOT EXISTS "lms_handoff_codes_user_id_idx" ON "lms_handoff_codes"("user_id");

-- Foreign keys
DO $$ BEGIN ALTER TABLE "lms_courses" ADD CONSTRAINT "lms_courses_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_course_modules" ADD CONSTRAINT "lms_course_modules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_lessons" ADD CONSTRAINT "lms_lessons_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_lessons" ADD CONSTRAINT "lms_lessons_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "lms_course_modules"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_learning_paths" ADD CONSTRAINT "lms_learning_paths_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_learning_path_courses" ADD CONSTRAINT "lms_learning_path_courses_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "lms_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_learning_path_courses" ADD CONSTRAINT "lms_learning_path_courses_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_assignment_rules" ADD CONSTRAINT "lms_assignment_rules_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_assignment_rules" ADD CONSTRAINT "lms_assignment_rules_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_assignment_rules" ADD CONSTRAINT "lms_assignment_rules_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "lms_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_enrollments" ADD CONSTRAINT "lms_enrollments_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_enrollments" ADD CONSTRAINT "lms_enrollments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_enrollments" ADD CONSTRAINT "lms_enrollments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_enrollments" ADD CONSTRAINT "lms_enrollments_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "lms_assignment_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_lesson_progress" ADD CONSTRAINT "lms_lesson_progress_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "lms_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_lesson_progress" ADD CONSTRAINT "lms_lesson_progress_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lms_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quizzes" ADD CONSTRAINT "lms_quizzes_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quizzes" ADD CONSTRAINT "lms_quizzes_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lms_lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_questions" ADD CONSTRAINT "lms_questions_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "lms_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quiz_attempts" ADD CONSTRAINT "lms_quiz_attempts_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "lms_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quiz_attempts" ADD CONSTRAINT "lms_quiz_attempts_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "lms_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quiz_unlocks" ADD CONSTRAINT "lms_quiz_unlocks_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "lms_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "lms_quiz_unlocks" ADD CONSTRAINT "lms_quiz_unlocks_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "lms_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
