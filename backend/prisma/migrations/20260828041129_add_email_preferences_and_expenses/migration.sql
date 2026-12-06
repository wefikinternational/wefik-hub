/*
  Warnings:

  - You are about to drop the column `head_id` on the `departments` table. All the data in the column will be lost.
  - You are about to drop the column `level` on the `designations` table. All the data in the column will be lost.
  - You are about to drop the column `manager_id` on the `employees` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[code]` on the table `departments` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[code]` on the table `designations` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED', 'OTHER');

-- CreateEnum
CREATE TYPE "Track" AS ENUM ('IC', 'MANAGEMENT', 'SUPPORT');

-- CreateEnum
CREATE TYPE "AssignmentReason" AS ENUM ('JOINING', 'PROMOTION', 'LATERAL_MOVE', 'DEPARTMENT_TRANSFER', 'TRACK_CHANGE', 'DEMOTION', 'CORRECTION', 'CONVERSION', 'MANAGER_CHANGE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ApprovalStatus" ADD VALUE 'REIMBURSED';
ALTER TYPE "ApprovalStatus" ADD VALUE 'EXPIRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmployeeStatus" ADD VALUE 'ON_LEAVE';
ALTER TYPE "EmployeeStatus" ADD VALUE 'EXITED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmploymentType" ADD VALUE 'TRAINEE';
ALTER TYPE "EmploymentType" ADD VALUE 'PROBATION';
ALTER TYPE "EmploymentType" ADD VALUE 'CONSULTANT';

-- DropForeignKey
ALTER TABLE "employees" DROP CONSTRAINT "employees_manager_id_fkey";

-- DropIndex
DROP INDEX "employees_org_id_dept_id_idx";

-- DropIndex
DROP INDEX "employees_org_id_status_idx";

-- AlterTable
ALTER TABLE "attendance" ADD COLUMN     "check_in_ip" TEXT,
ADD COLUMN     "check_out_ip" TEXT,
ADD COLUMN     "is_offline_sync" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "shift_id" TEXT,
ADD COLUMN     "working_from" TEXT DEFAULT 'Office';

-- AlterTable
ALTER TABLE "departments" DROP COLUMN "head_id",
ADD COLUMN     "code" TEXT,
ADD COLUMN     "cost_center" TEXT,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "short_name" TEXT,
ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "designations" DROP COLUMN "level",
ADD COLUMN     "code" TEXT,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "is_people_manager" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "level_id" TEXT,
ADD COLUMN     "maxCtc" DECIMAL(12,2),
ADD COLUMN     "minCtc" DECIMAL(12,2),
ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "track" "Track",
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "employees" DROP COLUMN "manager_id",
ADD COLUMN     "aadhar_no" TEXT,
ADD COLUMN     "bank_account_branch" TEXT,
ADD COLUMN     "bank_account_name" TEXT,
ADD COLUMN     "bank_account_number" TEXT,
ADD COLUMN     "bank_ifsc" TEXT,
ADD COLUMN     "bank_name" TEXT,
ADD COLUMN     "dotted_line_to_id" TEXT,
ADD COLUMN     "emergency_contacts" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "exit_date" DATE,
ADD COLUMN     "fathers_name" TEXT,
ADD COLUMN     "highest_education" TEXT,
ADD COLUMN     "hourly_rate" DOUBLE PRECISION,
ADD COLUMN     "language" TEXT,
ADD COLUMN     "marital_status" "MaritalStatus",
ADD COLUMN     "mothers_name" TEXT,
ADD COLUMN     "notice_period_end_date" DATE,
ADD COLUMN     "notice_period_start_date" DATE,
ADD COLUMN     "pan_no" TEXT,
ADD COLUMN     "permanent_address" TEXT,
ADD COLUMN     "permanent_city" TEXT,
ADD COLUMN     "permanent_pincode" TEXT,
ADD COLUMN     "permanent_state" TEXT,
ADD COLUMN     "personal_email" TEXT,
ADD COLUMN     "previous_college" TEXT,
ADD COLUMN     "previous_company_name" TEXT,
ADD COLUMN     "reports_to_id" TEXT,
ADD COLUMN     "skills" TEXT,
ADD COLUMN     "uan_no" TEXT,
ADD COLUMN     "years_of_experience" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "leave_balances" ADD COLUMN     "is_manual_hr_allocation" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "leave_requests" ADD COLUMN     "day_statuses" JSONB,
ADD COLUMN     "files" JSONB;

-- AlterTable
ALTER TABLE "payroll_records" ADD COLUMN     "component_snapshot" JSONB,
ADD COLUMN     "unapproved_leave_deduction" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "salary_components" ADD COLUMN     "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_preferences" JSONB NOT NULL DEFAULT '{"leaves": true, "payslips": true, "expenses": true, "announcements": true}';

-- CreateTable
CREATE TABLE "levels" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "band" TEXT,
    "minExpYear" INTEGER,
    "maxExpYear" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_designations" (
    "org_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "designation_id" TEXT NOT NULL,
    "max_headcount" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_designations_pkey" PRIMARY KEY ("department_id","designation_id")
);

-- CreateTable
CREATE TABLE "employee_assignments" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "department_id" TEXT,
    "designation_id" TEXT,
    "level_id" TEXT,
    "reason" "AssignmentReason" NOT NULL DEFAULT 'JOINING',
    "notes" TEXT,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "reports_to_id" TEXT,

    CONSTRAINT "employee_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_heads" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "department_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_heads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_capabilities" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_capabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracker_attendance" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "total_minutes" INTEGER NOT NULL DEFAULT 0,
    "idle_minutes" INTEGER NOT NULL DEFAULT 0,
    "first_punch_in" TIMESTAMP(3),
    "last_punch_out" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "tracker_source" TEXT NOT NULL DEFAULT 'watchme',
    "tracker_user_id" TEXT,

    CONSTRAINT "tracker_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_policies" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "threshold_hours" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "overtime_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_requests" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "overtime_hours" DOUBLE PRECISION NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "manager_id" TEXT,
    "manager_notes" TEXT,
    "payroll_month" INTEGER,
    "payroll_year" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "overtime_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "strict_attendance_policies" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "absent_threshold" DOUBLE PRECISION NOT NULL DEFAULT 3.5,
    "half_day_threshold" DOUBLE PRECISION NOT NULL DEFAULT 7.0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "strict_attendance_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unapproved_leave_policies" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "multiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unapproved_leave_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "type" TEXT NOT NULL DEFAULT 'INFO',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "read_by" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "recipient_id" TEXT NOT NULL,
    "sender_id" TEXT,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "link" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appreciations" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "award_name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appreciations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_requests" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT,
    "receipt_url" TEXT,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" TEXT,
    "payroll_month" INTEGER,
    "payroll_year" INTEGER,
    "department_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "levels_org_id_rank_idx" ON "levels"("org_id", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "levels_org_id_code_key" ON "levels"("org_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "levels_org_id_rank_key" ON "levels"("org_id", "rank");

-- CreateIndex
CREATE INDEX "department_designations_designation_id_idx" ON "department_designations"("designation_id");

-- CreateIndex
CREATE INDEX "department_designations_org_id_idx" ON "department_designations"("org_id");

-- CreateIndex
CREATE INDEX "employee_assignments_org_id_idx" ON "employee_assignments"("org_id");

-- CreateIndex
CREATE INDEX "employee_assignments_employee_id_effective_from_idx" ON "employee_assignments"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "employee_assignments_department_id_idx" ON "employee_assignments"("department_id");

-- CreateIndex
CREATE INDEX "employee_assignments_effective_to_idx" ON "employee_assignments"("effective_to");

-- CreateIndex
CREATE INDEX "department_heads_org_id_idx" ON "department_heads"("org_id");

-- CreateIndex
CREATE INDEX "department_heads_department_id_effective_to_idx" ON "department_heads"("department_id", "effective_to");

-- CreateIndex
CREATE INDEX "department_heads_employee_id_idx" ON "department_heads"("employee_id");

-- CreateIndex
CREATE INDEX "employee_capabilities_org_id_idx" ON "employee_capabilities"("org_id");

-- CreateIndex
CREATE INDEX "employee_capabilities_capability_idx" ON "employee_capabilities"("capability");

-- CreateIndex
CREATE UNIQUE INDEX "employee_capabilities_employee_id_capability_effective_from_key" ON "employee_capabilities"("employee_id", "capability", "effective_from");

-- CreateIndex
CREATE INDEX "tracker_attendance_org_id_date_idx" ON "tracker_attendance"("org_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "tracker_attendance_employee_id_date_key" ON "tracker_attendance"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "overtime_policies_org_id_key" ON "overtime_policies"("org_id");

-- CreateIndex
CREATE INDEX "overtime_requests_org_id_idx" ON "overtime_requests"("org_id");

-- CreateIndex
CREATE INDEX "overtime_requests_employee_id_idx" ON "overtime_requests"("employee_id");

-- CreateIndex
CREATE INDEX "overtime_requests_manager_id_idx" ON "overtime_requests"("manager_id");

-- CreateIndex
CREATE UNIQUE INDEX "overtime_requests_employee_id_date_key" ON "overtime_requests"("employee_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "strict_attendance_policies_org_id_key" ON "strict_attendance_policies"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "unapproved_leave_policies_org_id_key" ON "unapproved_leave_policies"("org_id");

-- CreateIndex
CREATE INDEX "notifications_org_id_recipient_id_is_read_idx" ON "notifications"("org_id", "recipient_id", "is_read");

-- CreateIndex
CREATE INDEX "appreciations_org_id_date_idx" ON "appreciations"("org_id", "date" DESC);

-- CreateIndex
CREATE INDEX "expense_categories_org_id_idx" ON "expense_categories"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_org_id_name_key" ON "expense_categories"("org_id", "name");

-- CreateIndex
CREATE INDEX "expense_requests_org_id_idx" ON "expense_requests"("org_id");

-- CreateIndex
CREATE INDEX "expense_requests_employee_id_idx" ON "expense_requests"("employee_id");

-- CreateIndex
CREATE INDEX "expense_requests_status_idx" ON "expense_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE INDEX "departments_parent_id_idx" ON "departments"("parent_id");

-- CreateIndex
CREATE INDEX "departments_is_active_idx" ON "departments"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "designations_code_key" ON "designations"("code");

-- CreateIndex
CREATE INDEX "designations_level_id_idx" ON "designations"("level_id");

-- CreateIndex
CREATE INDEX "designations_track_idx" ON "designations"("track");

-- CreateIndex
CREATE INDEX "employees_org_id_idx" ON "employees"("org_id");

-- CreateIndex
CREATE INDEX "employees_user_id_idx" ON "employees"("user_id");

-- CreateIndex
CREATE INDEX "employees_reports_to_id_idx" ON "employees"("reports_to_id");

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "designations" ADD CONSTRAINT "designations_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_dotted_line_to_id_fkey" FOREIGN KEY ("dotted_line_to_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_reports_to_id_fkey" FOREIGN KEY ("reports_to_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "levels" ADD CONSTRAINT "levels_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_designations" ADD CONSTRAINT "department_designations_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_designations" ADD CONSTRAINT "department_designations_designation_id_fkey" FOREIGN KEY ("designation_id") REFERENCES "designations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_designations" ADD CONSTRAINT "department_designations_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_designation_id_fkey" FOREIGN KEY ("designation_id") REFERENCES "designations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_level_id_fkey" FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_assignments" ADD CONSTRAINT "employee_assignments_reports_to_id_fkey" FOREIGN KEY ("reports_to_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_heads" ADD CONSTRAINT "department_heads_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_heads" ADD CONSTRAINT "department_heads_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_heads" ADD CONSTRAINT "department_heads_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_capabilities" ADD CONSTRAINT "employee_capabilities_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_capabilities" ADD CONSTRAINT "employee_capabilities_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shift_masters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracker_attendance" ADD CONSTRAINT "tracker_attendance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_policies" ADD CONSTRAINT "overtime_policies_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_requests" ADD CONSTRAINT "overtime_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_requests" ADD CONSTRAINT "overtime_requests_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_requests" ADD CONSTRAINT "overtime_requests_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "strict_attendance_policies" ADD CONSTRAINT "strict_attendance_policies_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unapproved_leave_policies" ADD CONSTRAINT "unapproved_leave_policies_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appreciations" ADD CONSTRAINT "appreciations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appreciations" ADD CONSTRAINT "appreciations_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_categories" ADD CONSTRAINT "expense_categories_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
