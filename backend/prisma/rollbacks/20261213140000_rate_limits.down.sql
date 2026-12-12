-- Reverts 20261213140000_rate_limits. Loses only in-flight rate-limit counters.
-- Deploy the previous API version first: it doesn't use this table.
DROP TABLE IF EXISTS "rate_limits";
