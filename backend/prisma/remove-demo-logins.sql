-- Removes the preset demo sign-ins that older versions of prisma/seed.ts created.
-- Run once in the live database (Supabase → SQL Editor). Employees, payroll and every
-- other record stay; only these logins and their sessions go. Safe to run again.
-- It stops without changing anything if it would leave no active @wefik.in super admin.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users WHERE role = 'SUPER_ADMIN' AND active AND lower(email) LIKE '%@wefik.in'
  ) THEN
    RAISE EXCEPTION 'No active @wefik.in super admin yet. Create one first, or you would be locked out. Nothing was changed.';
  END IF;
END $$;

DELETE FROM users WHERE lower(email) IN (
  'superadmin@wefikhr.test',
  'admin@acmecorp.com', 'hr@acmecorp.com', 'rahul.v@acmecorp.com', 'ananya.g@acmecorp.com',
  'kiran.p@acmecorp.com', 'sneha.n@acmecorp.com', 'arjun.m@acmecorp.com'
);

COMMIT;

-- What is left that is not a @wefik.in address. These may be real staff, so nothing here is
-- removed: check the list, and deactivate anyone you don't recognise in the HR portal.
SELECT email, role, active, last_login_at FROM users
WHERE lower(email) NOT LIKE '%@wefik.in' ORDER BY role, email;
