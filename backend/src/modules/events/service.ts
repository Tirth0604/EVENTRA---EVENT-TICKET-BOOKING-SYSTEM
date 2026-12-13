import { Prisma, type Event } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { AppError } from '../../errors/AppError.js';
import type { Clock } from '../../utils/clock.js';
import { isUuid } from '../../utils/ids.js';
import { paginate } from '../../utils/pagination.js';
import { enqueueEmail } from '../mail/outbox.js';
import { eventChangedEmail } from '../mail/templates.js';
import { presentEvent } from './presenter.js';
import {
  LIMITS,
  type CreateEventInput,
  type SearchEventsInput,
  type UpdateEventInput,
} from './schemas.js';

type Tx = Prisma.TransactionClient;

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
  if (f.city) and.push({ city: { equals: f.city, mode: 'insensitive' } });
  if (f.available) and.push({ seatsAvailable: { gt: 0 } });

  return {
    deletedAt: null,
    AND: and,
    ...(f.name && { name: ci(f.name) }),
    ...(f.venue && { venue: ci(f.venue) }),
    ...(f.q && { OR: [{ name: ci(f.q) }, { venue: ci(f.q) }, { city: ci(f.q) }] }),
    ...(f.category && { category: f.category }),
    ...((f.minPrice !== undefined || f.maxPrice !== undefined) && {
      ticketPrice: { gte: f.minPrice, lte: f.maxPrice },
    }),
  };
}

/** JSON-safe value for the audit log. */
const plain = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));

/** Field-by-field differences between the stored event and an update, for the audit log. */
function diff(before: Event, input: UpdateEventInput) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const [key, to] of Object.entries(input)) {
    const from = before[key as keyof Event];
    if (JSON.stringify(plain(from)) !== JSON.stringify(plain(to)))
      changes[key] = { from: plain(from), to: plain(to) };
  }
  return changes;
}

const audit = (
  tx: Tx,
  actorId: string,
  action: string,
  entityId: string,
  changes?: Prisma.InputJsonValue,
) => tx.auditLog.create({ data: { actorId, action, entityType: 'EVENT', entityId, changes } });

export function createEventService(db: Db, clock: Clock, appUrl: string) {
  async function findActive(id: string) {
    if (!isUuid(id)) return null;
    return db.event.findFirst({ where: { id, deletedAt: null } });
  }

  /** Locks the event row so concurrent bookings can't slip between a check and a change. */
  async function lockActive(tx: Tx, id: string) {
    const [row] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM events WHERE id = ${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
    if (!row) throw eventNotFound();
    return tx.event.findUniqueOrThrow({ where: { id } });
  }

  /**
   * Tells confirmed ticket holders about a new date, time or venue, in the same transaction:
   * one email per person, listing all of their affected bookings.
   * shortcut: queued inside the transaction; fine for thousands of holders,
   * move to a background fan-out job if events grow to hundreds of thousands.
   */
  async function notifyHolders(tx: Tx, event: Event) {
    const bookings = await tx.booking.findMany({
      where: { eventId: event.id, status: 'CONFIRMED' },
      include: { user: true },
      orderBy: { bookedAt: 'asc' },
    });
    const byUser = new Map<string, typeof bookings>();
    for (const b of bookings) byUser.set(b.userId, [...(byUser.get(b.userId) ?? []), b]);
    for (const own of byUser.values()) {
      const facts = own.map((b) => ({ ...b, totalPrice: Number(b.totalPrice), event }));
      await enqueueEmail(tx, 'event_changed', eventChangedEmail(own[0]!.user, facts, appUrl));
    }
  }

  return {
    async create(input: CreateEventInput, actorId: string) {
      if (input.startsAt.getTime() <= clock().getTime()) {
        throw AppError.badRequest('VALIDATION_ERROR', 'Event must start in the future.', [
          { field: 'startsAt', message: 'Event must start in the future.' },
        ]);
      }
      try {
        const event = await db.$transaction(async (tx) => {
          const e = await tx.event.create({ data: { ...input, seatsAvailable: input.totalSeats } });
          await audit(tx, actorId, 'EVENT_CREATED', e.id, {
            eventCode: e.eventCode,
            name: e.name,
            city: e.city,
            startsAt: e.startsAt.toISOString(),
            ticketPrice: e.ticketPrice,
            totalSeats: e.totalSeats,
          });
          return e;
        });
        return presentEvent(event, clock());
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
    },

    /** Cities that have upcoming events, busiest first (for the location filter). */
    async cities() {
      const rows = await db.event.groupBy({
        by: ['city'],
        where: { deletedAt: null, startsAt: { gt: clock() } },
        _count: { _all: true },
      });
      return rows
        .map((r) => ({ city: r.city, count: r._count._all }))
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

    async update(id: string, input: UpdateEventInput, actorId: string) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      try {
        const updated = await db.$transaction(async (tx) => {
          const before = await lockActive(tx, id);
          if (input.startsAt && input.startsAt.getTime() <= now.getTime()) {
            const active = await tx.booking.count({ where: { eventId: id, status: 'CONFIRMED' } });
            if (active > 0) {
              throw AppError.conflict(
                'RESCHEDULE_NOT_ALLOWED',
                'An event with confirmed bookings cannot be moved into the past.',
              );
            }
          }
          const changes = diff(before, input);
          const after = await tx.event.update({ where: { id }, data: input });
          if (Object.keys(changes).length > 0)
            await audit(tx, actorId, 'EVENT_UPDATED', id, changes as Prisma.InputJsonObject);
          if (changes.startsAt || changes.venue || changes.city) await notifyHolders(tx, after);
          return after;
        });
        return presentEvent(updated, now);
      } catch (e) {
        if (isUniqueViolation(e)) throw duplicateCode();
        throw e;
      }
    },

    async remove(id: string, actorId: string) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      await db.$transaction(async (tx) => {
        await lockActive(tx, id);
        const active = await tx.booking.count({ where: { eventId: id, status: 'CONFIRMED' } });
        if (active > 0) {
          throw AppError.conflict(
            'EVENT_HAS_ACTIVE_BOOKINGS',
            `This event has ${active} confirmed booking${active === 1 ? '' : 's'} and cannot be deleted. Bookings must be cancelled first.`,
            { confirmedBookings: active },
          );
        }
        await tx.event.update({ where: { id }, data: { deletedAt: now } });
        await audit(tx, actorId, 'EVENT_DELETED', id);
      });
    },

    /** Increments total and available seats atomically, capped to prevent integer overflow. */
    async addSeats(id: string, seats: number, actorId: string) {
      if (!isUuid(id)) throw eventNotFound();
      const now = clock();
      const event = await db.$transaction(async (tx) => {
        const before = await lockActive(tx, id);
        if (before.totalSeats + seats > LIMITS.maxSeatsPerEvent) {
          throw AppError.badRequest(
            'INVALID_SEAT_QUANTITY',
            `An event can have at most ${LIMITS.maxSeatsPerEvent.toLocaleString('en-IN')} seats (currently ${before.totalSeats.toLocaleString('en-IN')}).`,
          );
        }
        const after = await tx.event.update({
          where: { id },
          data: {
            totalSeats: { increment: seats },
            seatsAvailable: { increment: seats },
            updatedAt: now,
          },
        });
        await audit(tx, actorId, 'SEATS_ADDED', id, {
          seats,
          totalSeats: { from: before.totalSeats, to: after.totalSeats },
        });
        return after;
      });
      return presentEvent(event, now);
    },

    async getById(id: string) {
      const event = await findActive(id);
      if (!event) throw eventNotFound();
      return presentEvent(event, clock());
    },

    /** Newest first, with the admin who made each change. */
    async auditTrail(id: string) {
      if (!isUuid(id)) throw eventNotFound();
      const rows = await db.auditLog.findMany({
        where: { entityType: 'EVENT', entityId: id },
        include: { actor: { select: { id: true, name: true, email: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      return rows.map((r) => ({
        id: r.id,
        action: r.action,
        changes: r.changes,
        createdAt: r.createdAt.toISOString(),
        actor: r.actor,
      }));
    },
  };
}

export type EventService = ReturnType<typeof createEventService>;
