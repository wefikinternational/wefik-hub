-- Idempotent migration: Payroll V2 schema + statutory config (safe on DBs created via `db push`)

DO $$ BEGIN
  CREATE TYPE "ComponentCalcType" AS ENUM ('FIXED', 'PERCENT_OF_CTC', 'PERCENT_OF_BASIC', 'PERCENT_OF_GROSS', 'FORMULA', 'ATTENDANCE_DERIVED', 'STATUTORY', 'REMAINDER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Existing databases created before this change need the new calc type:
ALTER TYPE "ComponentCalcType" ADD VALUE IF NOT EXISTS 'REMAINDER';
DO $$ BEGIN
  CREATE TYPE "ComponentFrequency" AS ENUM ('MONTHLY', 'ANNUAL', 'ONE_TIME');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PayrollSource" AS ENUM ('SALARY', 'ATTENDANCE', 'LEAVE', 'OVERTIME', 'BONUS', 'EXPENSE', 'LOAN', 'MANUAL', 'STATUTORY', 'ARREAR', 'ADJUSTMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "RevisionStatus" AS ENUM ('DRAFT', 'APPROVED', 'ACTIVE', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SalaryComponentType" AS ENUM ('EARNING', 'EMPLOYEE_DEDUCTION', 'EMPLOYER_CONTRIBUTION', 'CTC_DEDUCTION', 'REIMBURSEMENT', 'ADJUSTMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "StatutoryType" AS ENUM ('PF', 'ESI', 'PROFESSIONAL_TAX', 'TDS');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


ALTER TABLE "employee_pf_settings" ADD COLUMN IF NOT EXISTS "esi_opt_in" BOOLEAN NOT NULL DEFAULT TRUE;
CREATE UNIQUE INDEX IF NOT EXISTS "employee_pf_settings_employee_id_key" ON "employee_pf_settings"("employee_id");

CREATE TABLE IF NOT EXISTS "employee_salary_assignments" (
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

ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "employee_id" TEXT NOT NULL;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "template_id" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "current_revision_id" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "payment_mode" TEXT NOT NULL DEFAULT 'BANK_TRANSFER';
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "bank_name" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "account_no" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "ifsc_code" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "pan_number" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "pf_number" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "uan_number" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "esi_number" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "effective_to" DATE;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "employee_salary_assignments" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "employee_salary_assignments_employee_id_key" ON "employee_salary_assignments"("employee_id");
CREATE UNIQUE INDEX IF NOT EXISTS "employee_salary_assignments_current_revision_id_key" ON "employee_salary_assignments"("current_revision_id");
CREATE INDEX IF NOT EXISTS "employee_salary_assignments_employee_id_idx" ON "employee_salary_assignments"("employee_id");

ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "statutory_config" JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_slug_key" ON "organizations"("slug");

ALTER TABLE "payroll_records" ADD COLUMN IF NOT EXISTS "payroll_run_id" TEXT;
ALTER TABLE "payroll_records" ADD COLUMN IF NOT EXISTS "paid_days" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "payroll_records" ADD COLUMN IF NOT EXISTS "employer_cost" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_records" ADD COLUMN IF NOT EXISTS "salary_revision_id" TEXT;
ALTER TABLE "payroll_records" ADD COLUMN IF NOT EXISTS "calculation_snapshot" JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_records_employee_id_year_month_key" ON "payroll_records"("employee_id", "year", "month");
CREATE INDEX IF NOT EXISTS "payroll_records_org_id_year_month_idx" ON "payroll_records"("org_id", "year", "month");
CREATE INDEX IF NOT EXISTS "payroll_records_payroll_run_id_idx" ON "payroll_records"("payroll_run_id");

CREATE TABLE IF NOT EXISTS "payroll_record_items" (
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
  "is_system_generated" BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT "payroll_record_items_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "payroll_record_id" TEXT NOT NULL;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "component_id" TEXT;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "component_name" TEXT NOT NULL;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "component_code" TEXT NOT NULL;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "component_type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING';
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "calculation_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED';
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "source" "PayrollSource" NOT NULL DEFAULT 'SALARY';
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "statutory_type" TEXT;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "taxable_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "remarks" TEXT;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "payroll_record_items" ADD COLUMN IF NOT EXISTS "is_system_generated" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS "payroll_record_items_payroll_record_id_idx" ON "payroll_record_items"("payroll_record_id");

CREATE TABLE IF NOT EXISTS "payroll_runs" (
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

ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "org_id" TEXT NOT NULL;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "month" INTEGER NOT NULL;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "year" INTEGER NOT NULL;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "period_start" DATE NOT NULL;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "period_end" DATE NOT NULL;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "pay_date" DATE;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT';
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "employee_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "total_gross" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "total_deductions" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "total_employer_cost" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "total_net_pay" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "processed_by" TEXT;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "approved_by" TEXT;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "processed_at" TIMESTAMP(3);
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP(3);
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMP(3);
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "payroll_runs" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "payroll_runs_org_id_year_month_key" ON "payroll_runs"("org_id", "year", "month");
CREATE INDEX IF NOT EXISTS "payroll_runs_org_id_year_month_idx" ON "payroll_runs"("org_id", "year", "month");

CREATE TABLE IF NOT EXISTS "salary_components_master" (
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
  "taxable" BOOLEAN NOT NULL DEFAULT TRUE,
  "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "mandatory" BOOLEAN NOT NULL DEFAULT FALSE,
  "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "statutory_type" "StatutoryType",
  "round_to" INTEGER,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "salary_components_master_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "org_id" TEXT NOT NULL;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "code" TEXT NOT NULL;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING';
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED';
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "default_formula_value" DECIMAL(12,4) NOT NULL DEFAULT 0;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "formula" TEXT;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "frequency" "ComponentFrequency" NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "taxable" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "mandatory" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "statutory_type" "StatutoryType";
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "round_to" INTEGER;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_components_master" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "salary_components_master_org_id_code_key" ON "salary_components_master"("org_id", "code");
CREATE INDEX IF NOT EXISTS "salary_components_master_org_id_idx" ON "salary_components_master"("org_id");

CREATE TABLE IF NOT EXISTS "salary_revision_items" (
  "id" TEXT NOT NULL,
  "revision_id" TEXT NOT NULL,
  "component_master_id" TEXT,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING',
  "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED',
  "monthly_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "annual_amount" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "taxable" BOOLEAN NOT NULL DEFAULT TRUE,
  "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE,
  "statutory_type" "StatutoryType",
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "salary_revision_items_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "revision_id" TEXT NOT NULL;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "component_master_id" TEXT;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "code" TEXT NOT NULL;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING';
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED';
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "monthly_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "annual_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "taxable" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "statutory_type" "StatutoryType";
ALTER TABLE "salary_revision_items" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "salary_revision_items_revision_id_idx" ON "salary_revision_items"("revision_id");

CREATE TABLE IF NOT EXISTS "salary_revisions_v2" (
  "id" TEXT NOT NULL,
  "assignment_id" TEXT,
  "employee_id" TEXT NOT NULL,
  "template_id" TEXT,
  "template_version_id" TEXT,
  "version_number" INTEGER NOT NULL DEFAULT 1,
  "annual_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "monthly_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0,
  "pf_opt_in" BOOLEAN NOT NULL DEFAULT TRUE,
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

ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "assignment_id" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "employee_id" TEXT NOT NULL;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "template_id" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "template_version_id" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "version_number" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "annual_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "monthly_ctc" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "pf_opt_in" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "vpf_amount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "effective_to" DATE;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "reason" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "document_url" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP(3);
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "status" "RevisionStatus" NOT NULL DEFAULT 'APPROVED';
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_revisions_v2" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "salary_revisions_v2_employee_id_idx" ON "salary_revisions_v2"("employee_id");
CREATE INDEX IF NOT EXISTS "salary_revisions_v2_employee_id_effective_from_idx" ON "salary_revisions_v2"("employee_id", "effective_from");

ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "active_version_id" TEXT;
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "pay_frequency" TEXT NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "is_default" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "salary_templates" ADD COLUMN IF NOT EXISTS "updated_by" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "salary_templates_active_version_id_key" ON "salary_templates"("active_version_id");
CREATE UNIQUE INDEX IF NOT EXISTS "salary_templates_org_id_name_key" ON "salary_templates"("org_id", "name");

CREATE TABLE IF NOT EXISTS "salary_template_items" (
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
  "taxable" BOOLEAN NOT NULL DEFAULT TRUE,
  "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE,
  "mandatory" BOOLEAN NOT NULL DEFAULT FALSE,
  "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE,
  "statutory_type" "StatutoryType",
  "round_to" INTEGER,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "salary_template_items_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "template_version_id" TEXT NOT NULL;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "component_master_id" TEXT;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "code" TEXT NOT NULL;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "type" "SalaryComponentType" NOT NULL DEFAULT 'EARNING';
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "calc_type" "ComponentCalcType" NOT NULL DEFAULT 'FIXED';
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "value" DECIMAL(12,4) NOT NULL DEFAULT 0;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "basis_component_id" TEXT;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "formula" TEXT;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "min_value" DECIMAL(15,2);
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "max_value" DECIMAL(15,2);
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "taxable" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "include_in_pf_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "include_in_esi_wage" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "mandatory" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "show_in_payslip" BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "statutory_type" "StatutoryType";
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "round_to" INTEGER;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_template_items" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "salary_template_items_template_version_id_idx" ON "salary_template_items"("template_version_id");

CREATE TABLE IF NOT EXISTS "salary_template_versions" (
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

ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "template_id" TEXT NOT NULL;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "version_number" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "change_notes" TEXT;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "effective_from" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "effective_to" DATE;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "status" "TemplateStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "created_by" TEXT;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "salary_template_versions" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "salary_template_versions_template_id_version_number_key" ON "salary_template_versions"("template_id", "version_number");
CREATE INDEX IF NOT EXISTS "salary_template_versions_template_id_status_idx" ON "salary_template_versions"("template_id", "status");

DO $$ BEGIN
  ALTER TABLE "employee_pf_settings" ADD CONSTRAINT "employee_pf_settings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "salary_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_salary_revision_id_fkey" FOREIGN KEY ("salary_revision_id") REFERENCES "salary_revisions_v2"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_records" ADD CONSTRAINT "payroll_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "payroll_record_items" ADD CONSTRAINT "payroll_record_items_payroll_record_id_fkey" FOREIGN KEY ("payroll_record_id") REFERENCES "payroll_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_components_master" ADD CONSTRAINT "salary_components_master_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revision_items" ADD CONSTRAINT "salary_revision_items_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "salary_revisions_v2"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revision_items" ADD CONSTRAINT "salary_revision_items_component_master_id_fkey" FOREIGN KEY ("component_master_id") REFERENCES "salary_components_master"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_revisions_v2" ADD CONSTRAINT "salary_revisions_v2_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_templates" ADD CONSTRAINT "salary_templates_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_template_items" ADD CONSTRAINT "salary_template_items_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "salary_template_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "salary_template_items" ADD CONSTRAINT "salary_template_items_component_master_id_fkey" FOREIGN KEY ("component_master_id") REFERENCES "salary_components_master"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;