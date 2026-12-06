-- Start of the current check-in session when an employee checks in again on the
-- same day. NULL = single session (worked time counts from check_in).
ALTER TABLE "attendance" ADD COLUMN "session_start" TIMESTAMP(3);
