-- WEFIK course library: which courses came from it, and who made a lesson's video.
ALTER TABLE "lms_courses" ADD COLUMN IF NOT EXISTS "library_slug" TEXT, ADD COLUMN IF NOT EXISTS "library_version" INTEGER;
ALTER TABLE "lms_lessons" ADD COLUMN IF NOT EXISTS "credit" TEXT;

-- The WEFIK document number and security code of a certificate, given by wefik.in.
ALTER TABLE "lms_certificates" ADD COLUMN IF NOT EXISTS "number" TEXT, ADD COLUMN IF NOT EXISTS "verify_code" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "lms_certificates_number_key" ON "lms_certificates"("number");

-- The test course, with its one enrolment and certificate.
DELETE FROM "lms_courses" c USING "organizations" o
  WHERE o."id" = c."org_id" AND o."slug" = 'wefik' AND c."title" = 'gta 6';
