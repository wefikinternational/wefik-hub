-- AlterTable
ALTER TABLE "lms_quiz_attempts" ADD COLUMN     "focus_lost" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "question_snapshot" JSONB;

-- AlterTable
ALTER TABLE "lms_quizzes" ADD COLUMN     "is_exam" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reveal_answers" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "lms_question_banks" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_question_banks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_bank_questions" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "bank_id" TEXT NOT NULL,
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "correct" JSONB NOT NULL DEFAULT '[]',
    "points" INTEGER NOT NULL DEFAULT 1,
    "explanation" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lms_bank_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lms_quiz_bank_draws" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "bank_id" TEXT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "lms_quiz_bank_draws_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_question_banks_org_id_name_key" ON "lms_question_banks"("org_id", "name");

-- CreateIndex
CREATE INDEX "lms_bank_questions_bank_id_idx" ON "lms_bank_questions"("bank_id");

-- CreateIndex
CREATE INDEX "lms_quiz_bank_draws_bank_id_idx" ON "lms_quiz_bank_draws"("bank_id");

-- CreateIndex
CREATE UNIQUE INDEX "lms_quiz_bank_draws_quiz_id_bank_id_key" ON "lms_quiz_bank_draws"("quiz_id", "bank_id");

-- AddForeignKey
ALTER TABLE "lms_question_banks" ADD CONSTRAINT "lms_question_banks_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_bank_questions" ADD CONSTRAINT "lms_bank_questions_bank_id_fkey" FOREIGN KEY ("bank_id") REFERENCES "lms_question_banks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_quiz_bank_draws" ADD CONSTRAINT "lms_quiz_bank_draws_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "lms_quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_quiz_bank_draws" ADD CONSTRAINT "lms_quiz_bank_draws_bank_id_fkey" FOREIGN KEY ("bank_id") REFERENCES "lms_question_banks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
