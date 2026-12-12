import { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { paginate } from '../../utils/pagination.js';
import { presentEvent } from './presenter.js';
import type { CreateEventInput, SearchEventsInput } from './schemas.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (f.endDate) and.push({ startsAt: f.endDate.exclusive ? { lt: f.endDate.value } : { lte: f.endDate.value } });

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
    if (!UUID.test(id)) return null;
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
        const event = await db.event.create({ data: { ...input, seatsAvailable: input.totalSeats } });
        return presentEvent(event, clock());
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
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

    async getById(id: string) {
      const event = await findActive(id);
      if (!event) throw eventNotFound();
      return presentEvent(event, clock());
    },
  };
}

export type EventService = ReturnType<typeof createEventService>;
