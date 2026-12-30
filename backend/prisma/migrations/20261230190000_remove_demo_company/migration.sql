-- 1. Permanently removes the demo company and everything that belongs to it.
--    Left alone if anyone in it has an address outside the demo domain: that would be real data.
DO $$
DECLARE
  target text;
  t text;
  n bigint;
  removed bigint;
BEGIN
  FOR target IN
    SELECT o."id" FROM "organizations" o
    WHERE (o."slug" = 'acme-corp' OR o."name" ILIKE 'acme corp%')
      AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."org_id" = o."id" AND u."email" NOT ILIKE '%@acmecorp.com')
      AND NOT EXISTS (SELECT 1 FROM "employees" e WHERE e."org_id" = o."id" AND e."email" NOT ILIKE '%@acmecorp.com')
  LOOP
    UPDATE "departments" SET "parent_id" = NULL WHERE "org_id" = target;
    -- Rows that others still point to go in a later round.
    FOR round IN 1..12 LOOP
      removed := 0;
      FOR t IN SELECT c.table_name FROM information_schema.columns c
               JOIN information_schema.tables x USING (table_schema, table_name)
               WHERE c.table_schema = current_schema() AND c.column_name = 'org_id' AND x.table_type = 'BASE TABLE'
      LOOP
        BEGIN
          EXECUTE format('DELETE FROM %I WHERE org_id = $1', t) USING target;
          GET DIAGNOSTICS n = ROW_COUNT;
          removed := removed + n;
        EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
          removed := removed + 1;
        END;
      END LOOP;
      EXIT WHEN removed = 0;
    END LOOP;
    DELETE FROM "organizations" WHERE "id" = target;
  END LOOP;

  DELETE FROM "password_reset_tokens" WHERE "email" ILIKE '%@acmecorp.com' OR "email" ILIKE '%@wefikhr.test';
  -- Demo logins that belong to no company. Only while a WEFIK super admin can sign in.
  IF EXISTS (SELECT 1 FROM "users" WHERE "role" = 'SUPER_ADMIN' AND "active" AND "email" ILIKE '%@wefik.in') THEN
    DELETE FROM "users" WHERE "org_id" IS NULL
      AND ("email" ILIKE '%@acmecorp.com' OR "email" ILIKE '%@wefikhr.test');
  END IF;
  -- One-minute sign-in codes of logins that no longer exist.
  DELETE FROM "lms_handoff_codes" h WHERE NOT EXISTS (SELECT 1 FROM "users" u WHERE u."id" = h."user_id");
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Demo company not removed, nothing changed: %', SQLERRM;
END $$;

-- 2. A long random temporary password for the HR login, replaced at first sign-in.
--    Created in the WEFIK company if it isn't there yet.
INSERT INTO "users" ("id", "org_id", "email", "password_hash", "role", "must_change_pass", "updated_at")
SELECT gen_random_uuid()::text, o."id", 'hr@wefik.in', 'x', 'HR_MANAGER', true, now()
FROM "organizations" o
WHERE o."name" ILIKE '%wefik%'
  AND (SELECT count(*) FROM "organizations" WHERE "name" ILIKE '%wefik%') = 1
  AND NOT EXISTS (SELECT 1 FROM "users" WHERE lower("email") = 'hr@wefik.in');

DELETE FROM "refresh_tokens" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE lower("email") = 'hr@wefik.in');

UPDATE "users"
SET "password_hash" = '$2b$12$inD/mPzMY4RpnAR9WOGmiegYg8HtafSaCwhX.s071Ym9r0TAnSLQq',
    "must_change_pass" = true, "active" = true, "failed_logins" = 0, "locked_until" = NULL, "updated_at" = now()
WHERE lower("email") = 'hr@wefik.in';
