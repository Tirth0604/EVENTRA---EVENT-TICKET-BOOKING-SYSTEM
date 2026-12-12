import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { isUuid } from '../../utils/ids.js';
import { paginate } from '../../utils/pagination.js';
import { eventNotFound } from '../events/service.js';
import { enqueueEmail } from '../mail/outbox.js';
import { bookingCancelledEmail, bookingConfirmedEmail } from '../mail/templates.js';
import { presentBooking } from './presenter.js';
import { generateBookingReference } from './reference.js';
import type { MyBookingsInput } from './schemas.js';

type Tx = Prisma.TransactionClient;

export interface BookOptions {
  /** Client-supplied key: a repeat of the same request returns the original booking. */
  idempotencyKey?: string;
  /** The unit price (paise) the customer reviewed; a guard only, the server price is always charged. */
  expectedUnitPrice?: number;
}

function isRawUniqueViolation(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    (e.code === 'P2002' || (e.code === 'P2010' && String(e.meta?.code) === '23505'))
  );
}

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export function createBookingService(db: Db, clock: Clock, appUrl: string) {
  /**
   * Claims seats and creates the booking in ONE SQL statement (data-modifying CTE), which
   * PostgreSQL executes atomically. The conditional UPDATE takes the event row lock and
   * re-checks `seats_available >= n` (and the reviewed price, if given) after any concurrent
   * writer commits, so inventory can never go negative and a booking never exists without its
   * seat deduction. The total is computed in BIGINT: price x quantity can exceed 32 bits.
   */
  async function claimSeats(
    tx: Tx,
    userId: string,
    eventId: string,
    tickets: number,
    now: Date,
    opts: BookOptions,
  ) {
    const expected = opts.expectedUnitPrice ?? null;
    return tx.$queryRaw<{ id: string }[]>`
      WITH claimed AS (
        UPDATE events
           SET seats_available = seats_available - ${tickets}::int, updated_at = ${now}
         WHERE id = ${eventId}::uuid
           AND deleted_at IS NULL
           AND starts_at > ${now}
           AND seats_available >= ${tickets}::int
           AND (${expected}::int IS NULL OR ticket_price = ${expected}::int)
     RETURNING id, ticket_price
      )
      INSERT INTO bookings (id, booking_reference, user_id, event_id, tickets, unit_ticket_price, total_price,
                            status, idempotency_key, booked_at, created_at, updated_at)
      SELECT gen_random_uuid(), ${generateBookingReference()}, ${userId}::uuid, claimed.id, ${tickets}::int,
             claimed.ticket_price, claimed.ticket_price::bigint * ${tickets}::bigint, 'CONFIRMED'::"BookingStatus",
             ${opts.idempotencyKey ?? null}, ${now}, ${now}, ${now}
        FROM claimed
   RETURNING id`;
  }

  /** The booking an Idempotency-Key already produced, if any; refuses a key reused for another request. */
  async function earlierBooking(
    userId: string,
    key: string | undefined,
    eventId: string,
    tickets: number,
  ) {
    if (!key) return null;
    const existing = await db.booking.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: key } },
      include: { event: true },
    });
    if (existing && (existing.eventId !== eventId || existing.tickets !== tickets)) {
      throw AppError.conflict(
        'IDEMPOTENCY_KEY_REUSED',
        'This Idempotency-Key was already used for a different booking request.',
      );
    }
    return existing;
  }

  /** Explains why the atomic claim matched no row. */
  async function explainRejection(
    eventId: string,
    now: Date,
    expectedUnitPrice?: number,
  ): Promise<never> {
    const event = await db.event.findFirst({ where: { id: eventId, deletedAt: null } });
    if (!event) throw eventNotFound();
    if (event.startsAt.getTime() <= now.getTime()) {
      throw AppError.conflict(
        'EVENT_ALREADY_STARTED',
        'This event has already started and can no longer be booked.',
      );
    }
    if (expectedUnitPrice !== undefined && expectedUnitPrice !== event.ticketPrice) {
      throw AppError.conflict(
        'PRICE_CHANGED',
        `The ticket price changed from ${rupees(expectedUnitPrice)} to ${rupees(event.ticketPrice)}. Please review and confirm again.`,
        { unitPrice: event.ticketPrice, seatsAvailable: event.seatsAvailable },
      );
    }
    const n = event.seatsAvailable;
    throw AppError.conflict(
      'INSUFFICIENT_SEATS',
      n === 0
        ? 'This event is sold out.'
        : `Only ${n} ticket${n === 1 ? ' is' : 's are'} currently available.`,
      { seatsAvailable: n },
    );
  }

  const bookingNotFound = () => AppError.notFound('BOOKING_NOT_FOUND', 'Booking not found.');

  /**
   * Cancels and restores inventory in ONE statement. The UPDATE on bookings only matches a
   * CONFIRMED booking owned by the caller whose event has not started; a concurrent duplicate
   * cancel waits for the row lock, re-checks status = CONFIRMED, and matches nothing, so seats
   * are restored exactly once. Lock order is always booking row → event row.
   */
  async function cancelAtomically(tx: Tx, userId: string, bookingId: string, now: Date) {
    return tx.$queryRaw<{ id: string }[]>`
      WITH cancelled AS (
        UPDATE bookings b
           SET status = 'CANCELLED'::"BookingStatus", cancelled_at = ${now}, updated_at = ${now}
          FROM events e
         WHERE b.id = ${bookingId}::uuid
           AND b.user_id = ${userId}::uuid
           AND b.status = 'CONFIRMED'
           AND e.id = b.event_id
           AND e.starts_at > ${now}
     RETURNING b.id, b.event_id, b.tickets
      ), restored AS (
        UPDATE events
           SET seats_available = events.seats_available + cancelled.tickets, updated_at = ${now}
          FROM cancelled
         WHERE events.id = cancelled.event_id
     RETURNING events.id
      )
      SELECT cancelled.id FROM cancelled JOIN restored ON restored.id = cancelled.event_id`;
  }

  /** Loads a booking with what its emails need. */
  const forEmail = (tx: Tx, id: string) =>
    tx.booking
      .findUniqueOrThrow({ where: { id }, include: { event: true, user: true } })
      .then((b) => ({ ...b, totalPrice: Number(b.totalPrice) }));

  return {
    async cancel(userId: string, bookingId: string) {
      if (!isUuid(bookingId)) throw bookingNotFound();
      const now = clock();
      const row = await db.$transaction(async (tx) => {
        const [cancelled] = await cancelAtomically(tx, userId, bookingId, now);
        if (cancelled) {
          const b = await forEmail(tx, cancelled.id);
          await enqueueEmail(tx, 'booking_cancelled', bookingCancelledEmail(b.user, b, appUrl));
        }
        return cancelled;
      });
      const booking = await db.booking.findFirst({
        where: { id: bookingId, userId },
        include: { event: true },
      });
      if (!booking) throw bookingNotFound();
      if (!row) {
        if (booking.status === 'CANCELLED') {
          throw AppError.conflict(
            'BOOKING_ALREADY_CANCELLED',
            'This booking has already been cancelled.',
          );
        }
        throw AppError.conflict(
          'CANCELLATION_NOT_ALLOWED',
          'This event has already started, so the booking can no longer be cancelled.',
        );
      }
      return presentBooking(booking, now);
    },

    async getForUser(userId: string, bookingId: string) {
      if (!isUuid(bookingId)) throw bookingNotFound();
      const booking = await db.booking.findFirst({
        where: { id: bookingId, userId },
        include: { event: true },
      });
      if (!booking) throw bookingNotFound();
      return presentBooking(booking, clock());
    },

    async listForUser(userId: string, q: MyBookingsInput) {
      const now = clock();
      const where: Prisma.BookingWhereInput = { userId };
      if (q.scope === 'cancelled') where.status = 'CANCELLED';
      if (q.scope === 'upcoming')
        Object.assign(where, { status: 'CONFIRMED', event: { startsAt: { gt: now } } });
      if (q.scope === 'past')
        Object.assign(where, { status: 'CONFIRMED', event: { startsAt: { lte: now } } });
      const [total, rows] = await db.$transaction([
        db.booking.count({ where }),
        db.booking.findMany({
          where,
          include: { event: true },
          orderBy: [{ bookedAt: q.sortOrder }, { id: q.sortOrder }],
          skip: (q.page - 1) * q.limit,
          take: q.limit,
        }),
      ]);
      return {
        items: rows.map((b) => presentBooking(b, now)),
        pagination: paginate(q.page, q.limit, total),
      };
    },

    /**
     * Claims seats, records the booking and queues its confirmation email in one transaction.
     * With an Idempotency-Key, a repeat of the same request returns the original booking
     * (`replayed: true`) instead of booking twice, including when the repeats race each other.
     */
    async book(userId: string, eventId: string, tickets: number, opts: BookOptions = {}) {
      if (!isUuid(eventId)) throw eventNotFound();
      const now = clock();
      const earlier = await earlierBooking(userId, opts.idempotencyKey, eventId, tickets);
      if (earlier) return { booking: presentBooking(earlier, now), replayed: true };

      for (let attempt = 0; ; attempt++) {
        try {
          const booking = await db.$transaction(async (tx) => {
            const [row] = await claimSeats(tx, userId, eventId, tickets, now, opts);
            if (!row) return null;
            const b = await forEmail(tx, row.id);
            await enqueueEmail(tx, 'booking_confirmed', bookingConfirmedEmail(b.user, b, appUrl));
            return tx.booking.findUniqueOrThrow({
              where: { id: row.id },
              include: { event: true },
            });
          });
          if (!booking) return explainRejection(eventId, now, opts.expectedUnitPrice);
          return { booking: presentBooking(booking, now), replayed: false };
        } catch (e) {
          if (!isRawUniqueViolation(e)) throw e;
          // A concurrent request with the same key won, or (rarely) the booking reference collided.
          const winner = await earlierBooking(userId, opts.idempotencyKey, eventId, tickets);
          if (winner) return { booking: presentBooking(winner, now), replayed: true };
          if (attempt >= 2) throw e;
        }
      }
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;
