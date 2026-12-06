/*
  Warnings:

  - The `status` column on the `payroll_records` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - You are about to drop the column `misc_ctc_amount` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `misc_ctc_enabled` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `misc_ctc_label` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `pf_admin_charge` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `pf_rate` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `prof_tax_fixed` on the `salary_templates` table. All the data in the column will be lost.
  - You are about to drop the column `prof_tax_slab` on the `salary_templates` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[active_version_id]` on the table `salary_templates` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "SalaryComponentType" AS ENUM ('EARNING', 'EMPLOYEE_DEDUCTION', 'EMPLOYER_CONTRIBUTION', 'CTC_DEDUCTION', 'REIMBURSEMENT', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "ComponentCalcType" AS ENUM ('FIXED', 'PERCENT_OF_CTC', 'PERCENT_OF_BASIC', 'PERCENT_OF_GROSS', 'FORMULA', 'ATTENDANCE_DERIVED', 'STATUTORY');

-- CreateEnum
CREATE TYPE "ComponentFrequency" AS ENUM ('MONTHLY', 'ANNUAL', 'ONE_TIME');

-- CreateEnum
CREATE TYPE "StatutoryType" AS ENUM ('PF', 'ESI', 'PROFESSIONAL_TAX', 'TDS');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RevisionStatus" AS ENUM ('DRAFT', 'APPROVED', 'ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayrollSource" AS ENUM ('SALARY', 'ATTENDANCE', 'LEAVE', 'OVERTIME', 'BONUS', 'EXPENSE', 'LOAN', 'MANUAL', 'STATUTORY', 'ARREAR', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PayrollRecordStatus" AS ENUM ('DRAFT', 'CALCULATED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'ON_HOLD', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PayrollStatus" ADD VALUE 'CALCULATING';
ALTER TYPE "PayrollStatus" ADD VALUE 'CALCULATED';
ALTER TYPE "PayrollStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "PayrollStatus" ADD VALUE 'APPROVED';
ALTER TYPE "PayrollStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "employee_pf_settings" ADD COLUMN     "esi_opt_in" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "payroll_records" ADD COLUMN     "calculation_snapshot" JSONB,
ADD COLUMN     "employer_cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "paid_days" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "payroll_run_id" TEXT,
ADD COLUMN     "salary_revision_id" TEXT,
DROP COLUMN "status",
ADD COLUMN     "status" "PayrollRecordStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "salary_templates" DROP COLUMN "misc_ctc_amount",
DROP COLUMN "misc_ctc_enabled",
DROP COLUMN "misc_ctc_label",
DROP COLUMN "pf_admin_charge",
DROP COLUMN "pf_rate",
DROP COLUMN "prof_tax_fixed",
DROP COLUMN "prof_tax_slab",
ADD COLUMN     "active_version_id" TEXT,
ADD COLUMN     "code" TEXT,
ADD COLUMN     "created_by" TEXT,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN     "is_default" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pay_frequency" TEXT NOT NULL DEFAULT 'MONTHLY',
ADD COLUMN     "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "updated_by" TEXT;

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "pay_date" DATE,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "employee_count" INTEGER NOT NULL DEFAULT 0,
    "total_gross" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "total_deductions" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "total_employer_cost" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "total_net_pay" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "created_by" TEXT,
    "processed_by" TEXT,
    "approved_by" TEXT,
    "processed_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_components_master" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING',
    "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED',
    "default_formula_value" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "formula" TEXT,
    "frequency" "ComponentFrequency" NOT NULL DEFAULT 'MONTHLY',
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT false,
    "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT false,
    "mandatory" BOOLEAN NOT NULL DEFAULT false,
    "show_in_payslip" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "statutory_type" "StatutoryType",
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_components_master_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_template_versions" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "change_notes" TEXT,
    "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" DATE,
    "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_template_items" (
    "id" TEXT NOT NULL,
    "template_version_id" TEXT NOT NULL,
    "component_master_id" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING',
    "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED',
    "value" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "basis_component_id" TEXT,
    "formula" TEXT,
    "min_value" DECIMAL(15,2),
    "max_value" DECIMAL(15,2),
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT false,
    "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT false,
    "mandatory" BOOLEAN NOT NULL DEFAULT false,
    "show_in_payslip" BOOLEAN NOT NULL DEFAULT true,
    "statutory_type" "StatutoryType",
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_template_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_assignments" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "template_id" TEXT,
    "current_revision_id" TEXT,
    "payment_mode" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
    "bank_name" TEXT,
    "account_no" TEXT,
    "ifsc_code" TEXT,
    "pan_number" TEXT,
    "pf_number" TEXT,
    "uan_number" TEXT,
    "esi_number" TEXT,
    "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE',
    "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" DATE,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_salary_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_revisions_v2" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT,
    "employee_id" TEXT NOT NULL,
    "template_id" TEXT,
    "template_version_id" TEXT,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "annual_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "monthly_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "pf_opt_in" BOOLEAN NOT NULL DEFAULT true,
    "vpf_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" DATE,
    "reason" TEXT,
    "document_url" TEXT,
    "approved_at" TIMESTAMP(3),
    "status" "RevisionStatus" NOT NULL DEFAULT 'APPROVED',
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_revisions_v2_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_revision_items" (
    "id" TEXT NOT NULL,
    "revision_id" TEXT NOT NULL,
    "component_master_id" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING',
    "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED',
    "monthly_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "annual_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT false,
    "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT false,
    "show_in_payslip" BOOLEAN NOT NULL DEFAULT true,
    "statutory_type" "StatutoryType",
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "salary_revision_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_record_items" (
    "id" TEXT NOT NULL,
    "payroll_record_id" TEXT NOT NULL,
    "component_id" TEXT,
    "component_name" TEXT NOT NULL,
    "component_code" TEXT NOT NULL,
    "component_type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING',
    "calculation_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED',
    "source" "PayrollSource" NOT NULL DEFAULT 'SALARY',
    "statutory_type" TEXT,
    "amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "taxable_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_system_generated" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "payroll_record_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payroll_runs_org_id_year_month_idx" ON "payroll_runs"("org_id", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_runs_org_id_year_month_key" ON "payroll_runs"("org_id", "year", "month");

-- CreateIndex
CREATE INDEX "salary_components_master_org_id_idx" ON "salary_components_master"("org_id");

-- CreateIndex
CREATE UNIQUE INDEX "salary_components_master_org_id_code_key" ON "salary_components_master"("org_id", "code");

-- CreateIndex
CREATE INDEX "salary_template_versions_template_id_status_idx" ON "salary_template_versions"("template_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "salary_template_versions_template_id_version_number_key" ON "salary_template_versions"("template_id", "version_number");

-- CreateIndex
CREATE INDEX "salary_template_items_template_version_id_idx" ON "salary_template_items"("template_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_assignments_employee_id_key" ON "employee_salary_assignments"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_assignments_current_revision_id_key" ON "employee_salary_assignments"("current_revision_id");

-- CreateIndex
CREATE INDEX "employee_salary_assignments_employee_id_idx" ON "employee_salary_assignments"("employee_id");

-- CreateIndex
CREATE INDEX "salary_revisions_v2_employee_id_idx" ON "salary_revisions_v2"("employee_id");

-- CreateIndex
CREATE INDEX "salary_revisions_v2_employee_id_effective_from_idx" ON "salary_revisions_v2"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "salary_revision_items_revision_id_idx" ON "salary_revision_items"("revision_id");

-- CreateIndex
CREATE INDEX "payroll_record_items_payroll_record_id_idx" ON "payroll_record_items"("payroll_record_id");

-- CreateIndex
CREATE INDEX "payroll_records_payroll_run_id_idx" ON "payroll_records"("payroll_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "salary_templates_active_version_id_key" ON "salary_templates"("active_version_id");

-- AddForeignKey
ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_salary_revision_id_fkey" FOREIGN KEY ("salary_revision_id") REFERENCES "salary_revisions_v2"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_components_master" ADD CONSTRAINT "salary_components_master_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_templates" ADD CONSTRAINT "salary_templates_active_version_id_fkey" FOREIGN KEY ("active_version_id") REFERENCES "salary_template_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_template_versions" ADD CONSTRAINT "salary_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "salary_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_template_items" ADD CONSTRAINT "salary_template_items_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "salary_template_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_template_items" ADD CONSTRAINT "salary_template_items_component_master_id_fkey" FOREIGN KEY ("component_master_id") REFERENCES "salary_components_master"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "salary_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_current_revision_id_fkey" FOREIGN KEY ("current_revision_id") REFERENCES "salary_revisions_v2"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_revisions_v2" ADD CONSTRAINT "salary_revisions_v2_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "employee_salary_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_revisions_v2" ADD CONSTRAINT "salary_revisions_v2_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_revision_items" ADD CONSTRAINT "salary_revision_items_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "salary_revisions_v2"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_revision_items" ADD CONSTRAINT "salary_revision_items_component_master_id_fkey" FOREIGN KEY ("component_master_id") REFERENCES "salary_components_master"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_record_items" ADD CONSTRAINT "payroll_record_items_payroll_record_id_fkey" FOREIGN KEY ("payroll_record_id") REFERENCES "payroll_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
