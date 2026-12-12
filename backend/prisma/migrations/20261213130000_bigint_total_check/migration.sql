-- The consistency check multiplied two 32-bit integers, which overflows before the comparison
-- for large orders (e.g. ₹1,00,000 x 1,000,000 tickets). Recompute it in BIGINT.
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_total_price_consistent_chk";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_price_consistent_chk"
  CHECK ("total_price" = "unit_ticket_price"::bigint * "tickets"::bigint);
