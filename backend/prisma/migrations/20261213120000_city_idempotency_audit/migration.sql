-- Structured event city, booking idempotency keys, 64-bit booking totals, admin audit log.

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "idempotency_key" VARCHAR(100),
ALTER COLUMN "total_price" SET DATA TYPE BIGINT;

-- AlterTable
-- Structured city, backfilled once from the venue text ("NSCI Dome, Mumbai" -> "Mumbai").
-- Venues without a comma get "Unspecified" and should be corrected by an admin.
ALTER TABLE "events" ADD COLUMN "city" VARCHAR(60);
UPDATE "events"
   SET "city" = CASE WHEN "venue" LIKE '%,%'
                     THEN left(initcap(btrim(regexp_replace("venue", '^.*,', ''))), 60)
                     ELSE 'Unspecified' END;
ALTER TABLE "events" ALTER COLUMN "city" SET NOT NULL;

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(40) NOT NULL,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" UUID NOT NULL,
    "changes" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_user_id_idempotency_key_key" ON "bookings"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "events_city_idx" ON "events"("city");

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

