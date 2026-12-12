import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { eventNotFound } from '../events/service.js';
import { presentBooking } from './presenter.js';
import { generateBookingReference } from './reference.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  async function explainRejection(eventId: string, tickets: number, now: Date): Promise<never> {
    const event = await db.event.findFirst({ where: { id: eventId, deletedAt: null } });
    if (!event) throw eventNotFound();
    if (event.startsAt.getTime() <= now.getTime()) {
      throw AppError.conflict('EVENT_ALREADY_STARTED', 'This event has already started and can no longer be booked.');
    }
    const n = event.seatsAvailable;
    throw AppError.conflict(
      'INSUFFICIENT_SEATS',
      n === 0 ? 'This event is sold out.' : `Only ${n} ticket${n === 1 ? ' is' : 's are'} currently available.`,
      { seatsAvailable: n },
    );
    void tickets;
  }

  return {
    async book(userId: string, eventId: string, tickets: number) {
      if (!UUID.test(eventId)) throw eventNotFound();
      const now = clock();
      const [row] = await claimSeats(userId, eventId, tickets, now);
      if (!row) return explainRejection(eventId, tickets, now);
      const booking = await db.booking.findUniqueOrThrow({ where: { id: row.id }, include: { event: true } });
      return presentBooking(booking, now);
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;
