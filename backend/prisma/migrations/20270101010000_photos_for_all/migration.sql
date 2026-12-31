-- Photos are asked of everybody; HR can pause or stop them for one person.
ALTER TABLE "clock_rules" ADD COLUMN "photo_off_until" DATE;
-- A rule for everyone saved while photos were still off by default would keep them off.
UPDATE "clock_rules" SET "photo_in" = true, "photo_out" = true WHERE "scope" = 'ORG';
