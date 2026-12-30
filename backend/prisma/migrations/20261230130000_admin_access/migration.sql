-- Restores access for the WEFIK admin and switches off the old demo logins.
-- The temporary password is long and random, and must be replaced at first sign-in.
-- Skipped on an empty database (a new install creates its own super admin).

INSERT INTO "users" ("id", "email", "password_hash", "role", "must_change_pass", "updated_at")
SELECT gen_random_uuid()::text, 'info@wefik.in', 'x', 'SUPER_ADMIN', true, now()
WHERE EXISTS (SELECT 1 FROM "users")
  AND NOT EXISTS (SELECT 1 FROM "users" WHERE lower("email") = 'info@wefik.in');

DELETE FROM "refresh_tokens" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE lower("email") = 'info@wefik.in');

UPDATE "users"
SET "password_hash" = '$2b$12$EZv4mSJDUUbBqQDZ3gVrseBbgt9szdtJXpC1e2dP2FFiUrW81WozC',
    "must_change_pass" = true, "active" = true, "failed_logins" = 0, "locked_until" = NULL, "updated_at" = now()
WHERE lower("email") = 'info@wefik.in';

-- Demo logins stay in the table but can't sign in. Only when a WEFIK super admin can.
UPDATE "users"
SET "active" = false, "updated_at" = now()
WHERE lower("email") IN (
    'superadmin@wefikhr.test', 'admin@acmecorp.com', 'hr@acmecorp.com', 'rahul.v@acmecorp.com',
    'ananya.g@acmecorp.com', 'kiran.p@acmecorp.com', 'sneha.n@acmecorp.com', 'arjun.m@acmecorp.com')
  AND EXISTS (SELECT 1 FROM "users" WHERE "role" = 'SUPER_ADMIN' AND "active" AND lower("email") LIKE '%@wefik.in');

DELETE FROM "refresh_tokens" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE NOT "active");
