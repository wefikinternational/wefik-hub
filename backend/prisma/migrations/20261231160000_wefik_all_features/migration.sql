-- This is WEFIK's own portal: no plan limits, no trial end and no cap on the number of employees.
UPDATE "organizations"
SET "plan" = 'ENTERPRISE', "plan_expires_at" = NULL, "trial_ends_at" = NULL, "employee_limit" = 0
WHERE "slug" = 'wefik';
