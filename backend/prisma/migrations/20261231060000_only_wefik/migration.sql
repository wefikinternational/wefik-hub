-- Leaves WEFIK as the only company. Every other company goes with everything in it.
-- WEFIK's own logins (@wefik.in) created inside another company move to WEFIK first.
-- Does nothing unless exactly one company has the slug 'wefik'.
DO $$
DECLARE
  home text;
  other text;
BEGIN
  SELECT "id" INTO STRICT home FROM "organizations" WHERE "slug" = 'wefik';
  UPDATE "users" SET "org_id" = home, "updated_at" = now()
    WHERE "email" ILIKE '%@wefik.in' AND "org_id" IS NOT NULL AND "org_id" <> home;
  FOR other IN SELECT "id" FROM "organizations" WHERE "id" <> home LOOP
    PERFORM "purge_organization"(other);
  END LOOP;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Other companies not removed, nothing changed: %', SQLERRM;
END $$;

-- The tester's record and the test course they completed. Kept if the person has any
-- payroll, attendance, leave or expense history, the same rule the HR app uses.
DO $$
DECLARE
  emp record;
BEGIN
  SELECT e."id", e."user_id" INTO STRICT emp FROM "employees" e JOIN "organizations" o ON o."id" = e."org_id"
    WHERE o."slug" = 'wefik' AND e."employee_code" = 'IB_PK032002001';
  IF NOT EXISTS (SELECT 1 FROM "payroll_records" WHERE "employee_id" = emp."id")
    AND NOT EXISTS (SELECT 1 FROM "attendance" WHERE "employee_id" = emp."id")
    AND NOT EXISTS (SELECT 1 FROM "leave_requests" WHERE "employee_id" = emp."id")
    AND NOT EXISTS (SELECT 1 FROM "expense_requests" WHERE "employee_id" = emp."id") THEN
    DELETE FROM "lms_quiz_attempts" WHERE "employee_id" = emp."id";
    DELETE FROM "employees" WHERE "id" = emp."id";
    DELETE FROM "users" WHERE "id" = emp."user_id";
    DELETE FROM "lms_courses" c USING "organizations" o
      WHERE o."id" = c."org_id" AND o."slug" = 'wefik' AND c."title" = 'gta 6'
        AND NOT EXISTS (SELECT 1 FROM "lms_enrollments" n WHERE n."course_id" = c."id");
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Test employee not removed, nothing changed: %', SQLERRM;
END $$;

-- The HR login must replace its temporary password at the next sign-in.
UPDATE "users" SET "must_change_pass" = true WHERE lower("email") = 'hr@wefik.in';
