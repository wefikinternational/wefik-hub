-- Conference room bookings (additive: one new table, nothing existing is altered)
CREATE TABLE IF NOT EXISTS "conference_bookings" (
    "id" TEXT NOT NULL,
    "org_id" TEXT NOT NULL,
    "user_id" TEXT,
    "booker_name" TEXT NOT NULL,
    "booking_date" DATE NOT NULL,
    "start_min" INTEGER NOT NULL,
    "end_min" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "series_id" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conference_bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conference_bookings_time_check" CHECK ("start_min" >= 0 AND "end_min" <= 1440 AND "end_min" > "start_min")
);

CREATE INDEX IF NOT EXISTS "conference_bookings_org_id_booking_date_idx" ON "conference_bookings"("org_id", "booking_date");
CREATE INDEX IF NOT EXISTS "conference_bookings_series_id_idx" ON "conference_bookings"("series_id");
CREATE INDEX IF NOT EXISTS "conference_bookings_user_id_idx" ON "conference_bookings"("user_id");

DO $$ BEGIN
  ALTER TABLE "conference_bookings" ADD CONSTRAINT "conference_bookings_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;