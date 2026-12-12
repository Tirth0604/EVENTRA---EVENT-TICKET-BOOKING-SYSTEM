import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { isUuid } from '../../utils/ids.js';
import { eventNotFound } from '../events/service.js';
import { presentBooking } from './presenter.js';
import { generateBookingReference } from './reference.js';
import type { MyBookingsInput } from './schemas.js';
import { paginate } from '../../utils/pagination.js';

function isRawUniqueViolation(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError &&
    (e.code === 'P2002' || (e.code === 'P2010' && String(e.meta?.code) === '23505'))
  );
}

export function createBookingService(db: Db, clock: Clock) {
  /**
   * Claims seats and creates the booking in ONE SQL statement (data-modifying CTE), which
   * PostgreSQL executes atomically. The conditional UPDATE takes the event row lock and
   * re-checks `seats_available >= n` after any concurrent writer commits, so inventory can
   * never go negative and a booking can never exist without its seat deduction (or vice versa).
   */
  async function claimSeats(userId: string, eventId: string, tickets: number, now: Date) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await db.$queryRaw<{ id: string }[]>`
          WITH claimed AS (
            UPDATE events
               SET seats_available = seats_available - ${tickets}::int, updated_at = ${now}
             WHERE id = ${eventId}::uuid
               AND deleted_at IS NULL
               AND starts_at > ${now}
               AND seats_available >= ${tickets}::int
         RETURNING id, ticket_price
          )
          INSERT INTO bookings (id, booking_reference, user_id, event_id, tickets,
                                unit_ticket_price, total_price, status, booked_at, created_at, updated_at)
          SELECT gen_random_uuid(), ${generateBookingReference()}, ${userId}::uuid, claimed.id, ${tickets}::int,
                 claimed.ticket_price, claimed.ticket_price * ${tickets}::int, 'CONFIRMED'::"BookingStatus",
                 ${now}, ${now}, ${now}
            FROM claimed
       RETURNING id`;
      } catch (e) {
        if (isRawUniqueViolation(e) && attempt < 2) continue; // booking reference collision: retry
        throw e;
      }
    }
    return [];
  }

  /** Explains why the atomic claim matched no row. */
  async function explainRejection(eventId: string, now: Date): Promise<never> {
    const event = await db.event.findFirst({ where: { id: eventId, deletedAt: null } });
    if (!event) throw eventNotFound();
    if (event.startsAt.getTime() <= now.getTime()) {
      throw AppError.conflict(
        'EVENT_ALREADY_STARTED',
        'This event has already started and can no longer be booked.',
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
   * cancel waits for the row lock, re-checks status = CONFIRMED, and matches nothing — so seats
   * are restored exactly once. Lock order is always booking row → event row.
   */
  async function cancelAtomically(userId: string, bookingId: string, now: Date) {
    return db.$queryRaw<{ id: string }[]>`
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

  return {
    async cancel(userId: string, bookingId: string) {
      if (!isUuid(bookingId)) throw bookingNotFound();
      const now = clock();
      const [row] = await cancelAtomically(userId, bookingId, now);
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

    async book(userId: string, eventId: string, tickets: number) {
      if (!isUuid(eventId)) throw eventNotFound();
      const now = clock();
      const [row] = await claimSeats(userId, eventId, tickets, now);
      if (!row) return explainRejection(eventId, now);
      const booking = await db.booking.findUniqueOrThrow({
        where: { id: row.id },
        include: { event: true },
      });
      return presentBooking(booking, now);
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;
