-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "audience" JSONB,
ADD COLUMN     "ends_on" DATE,
ADD COLUMN     "files" JSONB,
ADD COLUMN     "important" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "link" TEXT,
ADD COLUMN     "pinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "poll" JSONB,
ADD COLUMN     "reminded_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "optional_holidays" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "notice_votes" (
    "notice_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "choice" INTEGER NOT NULL,

    CONSTRAINT "notice_votes_pkey" PRIMARY KEY ("notice_id","employee_id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "text" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3),
    "place" TEXT,
    "link" TEXT,
    "audience" JSONB,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reminded_at" TIMESTAMP(3),

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_replies" (
    "event_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "coming" BOOLEAN NOT NULL,

    CONSTRAINT "event_replies_pkey" PRIMARY KEY ("event_id","employee_id")
);

-- CreateIndex
CREATE INDEX "events_org_id_starts_at_idx" ON "events"("org_id", "starts_at");

-- CreateIndex
CREATE INDEX "announcements_org_id_created_at_idx" ON "announcements"("org_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "notice_votes" ADD CONSTRAINT "notice_votes_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notice_votes" ADD CONSTRAINT "notice_votes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_replies" ADD CONSTRAINT "event_replies_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_replies" ADD CONSTRAINT "event_replies_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

