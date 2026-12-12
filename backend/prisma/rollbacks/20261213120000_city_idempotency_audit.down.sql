-- Reverts 20261213120000_city_idempotency_audit.
-- Loses: the city column (the venue text still holds what was there originally, but cities edited
-- since then are dropped), idempotency keys, and the admin audit log.
-- Fails if any booking total exceeds the 32-bit range.
DROP TABLE IF EXISTS "audit_logs";
DROP INDEX IF EXISTS "bookings_user_id_idempotency_key_key";
DROP INDEX IF EXISTS "events_city_idx";
ALTER TABLE "events" DROP COLUMN "city";
ALTER TABLE "bookings" DROP COLUMN "idempotency_key",
ALTER COLUMN "total_price" SET DATA TYPE INTEGER;
