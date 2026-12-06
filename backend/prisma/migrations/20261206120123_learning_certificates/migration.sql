-- AlterTable
ALTER TABLE "lms_courses" ADD COLUMN     "certificate_enabled" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "lms_certificates" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "employee_name" TEXT NOT NULL,
    "course_title" TEXT NOT NULL,
    "org_name" TEXT NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lms_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lms_certificates_enrollment_id_key" ON "lms_certificates"("enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "lms_certificates_code_key" ON "lms_certificates"("code");

-- CreateIndex
CREATE INDEX "lms_certificates_org_id_issued_at_idx" ON "lms_certificates"("org_id", "issued_at");

-- CreateIndex
CREATE INDEX "lms_certificates_employee_id_idx" ON "lms_certificates"("employee_id");

-- CreateIndex
CREATE INDEX "lms_certificates_course_id_idx" ON "lms_certificates"("course_id");

-- AddForeignKey
ALTER TABLE "lms_certificates" ADD CONSTRAINT "lms_certificates_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_certificates" ADD CONSTRAINT "lms_certificates_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "lms_enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_certificates" ADD CONSTRAINT "lms_certificates_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lms_certificates" ADD CONSTRAINT "lms_certificates_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "lms_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
