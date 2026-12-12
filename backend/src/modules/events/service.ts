import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { isUuid } from '../../utils/ids.js';
import { paginate } from '../../utils/pagination.js';
import { presentEvent } from './presenter.js';
import {
  LIMITS,
  type CreateEventInput,
  type SearchEventsInput,
  type UpdateEventInput,
} from './schemas.js';

export function isUniqueViolation(e: unknown) {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

const duplicateCode = () =>
  AppError.conflict('DUPLICATE_EVENT_CODE', 'An event with this event code already exists.');
export const eventNotFound = () => AppError.notFound('EVENT_NOT_FOUND', 'Event not found.');

function buildSearchWhere(f: SearchEventsInput, now: Date): Prisma.EventWhereInput {
  const ci = (value: string) => ({ contains: value, mode: 'insensitive' as const });
  const startsAt: Prisma.DateTimeFilter = { gt: now };
  const and: Prisma.EventWhereInput[] = [{ startsAt }];
  if (f.startDate) and.push({ startsAt: { gte: f.startDate.value } });
  if (f.endDate)
    and.push({
      startsAt: f.endDate.exclusive ? { lt: f.endDate.value } : { lte: f.endDate.value },
    });
  if (f.city) and.push({ venue: { endsWith: `, ${f.city}`, mode: 'insensitive' } });
  if (f.available) and.push({ seatsAvailable: { gt: 0 } });

  return {
    deletedAt: null,
    AND: and,
    ...(f.name && { name: ci(f.name) }),
    ...(f.venue && { venue: ci(f.venue) }),
    ...(f.q && { OR: [{ name: ci(f.q) }, { venue: ci(f.q) }] }),
    ...(f.category && { category: f.category }),
    ...((f.minPrice !== undefined || f.maxPrice !== undefined) && {
      ticketPrice: { gte: f.minPrice, lte: f.maxPrice },
    }),
  };
}

export function createEventService(db: Db, clock: Clock) {
  async function findActive(id: string) {
    if (!isUuid(id)) return null;
    return db.event.findFirst({ where: { id, deletedAt: null } });
  }

  return {
    async create(input: CreateEventInput) {
      if (input.startsAt.getTime() <= clock().getTime()) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Event must start in the future.', [
          { field: 'startsAt', message: 'Event must start in the future.' },
        ]);
      }
      try {
        const event = await db.event.create({
          data: { ...input, seatsAvailable: input.totalSeats },
        });
        return presentEvent(event, clock());
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
    },

    /** Cities that have upcoming events, busiest first (for the location filter). */
    async cities() {
      const rows = await db.event.findMany({
        where: { deletedAt: null, startsAt: { gt: clock() } },
        select: { venue: true },
      });
      const counts = new Map<string, number>();
      for (const { venue } of rows) {
        const city = venue.split(',').pop()!.trim();
        if (!city || city === venue.trim()) continue; // no "Place, City" shape
        const key = city.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return [...counts]
        .map(([city, count]) => ({ city, count }))
        .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
    },

    async search(filters: SearchEventsInput) {
      const now = clock();
      const where = buildSearchWhere(filters, now);
      const orderBy: Prisma.EventOrderByWithRelationInput[] = [
        { [filters.sortBy]: filters.sortOrder },
        { startsAt: 'asc' },
        { id: 'asc' }, // deterministic tie-breaker
      ];
      const [total, rows] = await db.$transaction([
        db.event.count({ where }),
        db.event.findMany({
          where,
          orderBy,
          skip: (filters.page - 1) * filters.limit,
          take: filters.limit,
        }),
      ]);
      return {
        items: rows.map((e) => presentEvent(e, now)),
        pagination: paginate(filters.page, filters.limit, total),
      };
    },

    async update(id: string, input: UpdateEventInput) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      try {
        const updated = await db.$transaction(async (tx) => {
          // Lock the event row so a concurrent booking cannot slip in between the check and the update.
          const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM events WHERE id = ${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
          if (locked.length === 0) throw eventNotFound();
          if (input.startsAt && input.startsAt.getTime() <= now.getTime()) {
            const active = await tx.booking.count({ where: { eventId: id, status: 'CONFIRMED' } });
            if (active > 0) {
              throw AppError.conflict(
                'RESCHEDULE_NOT_ALLOWED',
                'An event with confirmed bookings cannot be moved into the past.',
              );
            }
          }
          return tx.event.update({ where: { id }, data: input });
        });
        return presentEvent(updated, now);
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
    },

    async remove(id: string) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      await db.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM events WHERE id = ${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
        if (locked.length === 0) throw eventNotFound();
        const active = await tx.booking.count({ where: { eventId: id, status: 'CONFIRMED' } });
        if (active > 0) {
          throw AppError.conflict(
            'EVENT_HAS_ACTIVE_BOOKINGS',
            `This event has ${active} confirmed booking${active === 1 ? '' : 's'} and cannot be deleted. Bookings must be cancelled first.`,
            { confirmedBookings: active },
          );
        }
        await tx.event.update({ where: { id }, data: { deletedAt: now } });
      });
    },

    /** Increments total and available seats atomically, capped to prevent integer overflow. */
    async addSeats(id: string, seats: number) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      const rows = await db.$queryRaw<{ id: string }[]>`
        UPDATE events
           SET total_seats = total_seats + ${seats}::int,
               seats_available = seats_available + ${seats}::int,
               updated_at = ${now}
         WHERE id = ${id}::uuid AND deleted_at IS NULL
           AND total_seats + ${seats}::int <= ${LIMITS.maxSeatsPerEvent}::int
     RETURNING id`;
      const event = await findActive(id);
      if (!event) throw eventNotFound();
      if (rows.length === 0) {
        throw AppError.badRequest(
          'INVALID_SEAT_QUANTITY',
          `An event can have at most ${LIMITS.maxSeatsPerEvent.toLocaleString('en-IN')} seats (currently ${event.totalSeats.toLocaleString('en-IN')}).`,
        );
      }
      return presentEvent(event, now);
    },

    async getById(id: string) {
      const event = await findActive(id);
      if (!event) throw eventNotFound();
      return presentEvent(event, clock());
    },
  };
}

export type EventService = ReturnType<typeof createEventService>;
