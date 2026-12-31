-- Permanently removes one company and everything that belongs to it, including records
-- (audit log, payroll runs, reset links) that no other table links to.
-- All or nothing: any problem undoes the whole call. Used by OrganizationsService.deleteOrg.
CREATE OR REPLACE FUNCTION "purge_organization"(target text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  t text;
  n bigint;
  pending boolean;
BEGIN
  IF target IS NULL THEN RAISE EXCEPTION 'No organization given'; END IF;

  DELETE FROM "password_reset_tokens" p USING "users" u
    WHERE u."org_id" = target AND lower(p."email") = lower(u."email");
  DELETE FROM "lms_handoff_codes" h USING "users" u
    WHERE u."org_id" = target AND h."user_id" = u."id";
  UPDATE "departments" SET "parent_id" = NULL WHERE "org_id" = target;

  -- Every table with an org_id. Rows that others still point to go in a later round.
  FOR round IN 1..12 LOOP
    pending := false;
    FOR t IN
      SELECT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables x USING (table_schema, table_name)
      WHERE c.table_schema = current_schema() AND c.column_name = 'org_id' AND x.table_type = 'BASE TABLE'
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM %I WHERE org_id = $1', t) USING target;
        GET DIAGNOSTICS n = ROW_COUNT;
        IF n > 0 THEN pending := true; END IF;
      EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
        pending := true;
      END;
    END LOOP;
    EXIT WHEN NOT pending;
  END LOOP;
  IF pending THEN RAISE EXCEPTION 'Some records could not be removed'; END IF;

  DELETE FROM "organizations" WHERE "id" = target;
END $$;

-- Only the app's own database account may call it, never Supabase's public web API.
REVOKE ALL ON FUNCTION "purge_organization"(text) FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON FUNCTION "purge_organization"(text) FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON FUNCTION "purge_organization"(text) FROM authenticated; END IF;
END $$;
