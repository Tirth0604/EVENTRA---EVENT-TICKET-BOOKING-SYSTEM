-- Reverts 20261213130000_bigint_total_check (restores the 32-bit check).
-- Fails if any booking's unit_ticket_price * tickets exceeds the 32-bit range; fix those rows first.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_total_price_consistent_chk";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_price_consistent_chk" CHECK ("total_price" = "unit_ticket_price" * "tickets");
