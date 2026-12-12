-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "EventCategory" AS ENUM ('CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE', 'MUSIC', 'TECHNOLOGY', 'WORKSHOP', 'FESTIVAL', 'COMEDY', 'ART_CULTURE');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "event_code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(5000),
    "venue" VARCHAR(160) NOT NULL,
    "category" "EventCategory" NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_price" INTEGER NOT NULL,
    "total_seats" INTEGER NOT NULL,
    "seats_available" INTEGER NOT NULL,
    "image_url" VARCHAR(2048),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "booking_reference" VARCHAR(20) NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "tickets" INTEGER NOT NULL,
    "unit_ticket_price" INTEGER NOT NULL,
    "total_price" INTEGER NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "booked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "events_event_code_key" ON "events"("event_code");

-- CreateIndex
CREATE INDEX "events_starts_at_idx" ON "events"("starts_at");

-- CreateIndex
CREATE INDEX "events_category_idx" ON "events"("category");

-- CreateIndex
CREATE INDEX "events_ticket_price_idx" ON "events"("ticket_price");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_reference_key" ON "bookings"("booking_reference");

-- CreateIndex
CREATE INDEX "bookings_user_id_booked_at_idx" ON "bookings"("user_id", "booked_at");

-- CreateIndex
CREATE INDEX "bookings_event_id_status_idx" ON "bookings"("event_id", "status");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Business invariants enforced by PostgreSQL (not expressible in Prisma schema)
-- ---------------------------------------------------------------------------
ALTER TABLE "users" ADD CONSTRAINT "users_email_normalized_chk" CHECK ("email" = lower(btrim("email")));

ALTER TABLE "events" ADD CONSTRAINT "events_event_code_normalized_chk" CHECK ("event_code" = upper(btrim("event_code")) AND length("event_code") >= 3);
ALTER TABLE "events" ADD CONSTRAINT "events_ticket_price_non_negative_chk" CHECK ("ticket_price" >= 0);
ALTER TABLE "events" ADD CONSTRAINT "events_total_seats_positive_chk" CHECK ("total_seats" > 0 AND "total_seats" <= 1000000);
ALTER TABLE "events" ADD CONSTRAINT "events_seats_available_range_chk" CHECK ("seats_available" >= 0 AND "seats_available" <= "total_seats");

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_positive_chk" CHECK ("tickets" > 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_unit_price_non_negative_chk" CHECK ("unit_ticket_price" >= 0);
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_total_price_consistent_chk" CHECK ("total_price" = "unit_ticket_price" * "tickets");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_cancellation_consistent_chk" CHECK (
  ("status" = 'CONFIRMED' AND "cancelled_at" IS NULL) OR
  ("status" = 'CANCELLED' AND "cancelled_at" IS NOT NULL)
);

-- Case-insensitive search support
CREATE INDEX "events_name_lower_idx" ON "events" (lower("name"));
CREATE INDEX "events_upcoming_idx" ON "events" ("starts_at") WHERE "deleted_at" IS NULL;
