import type { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import type { Clock } from '../../utils/clock.js';
import { paginate } from '../../utils/pagination.js';
import { presentEvent } from '../events/presenter.js';
import type { AdminEventsInput } from './schemas.js';

export function createAdminService(db: Db, clock: Clock) {
  return {
    async stats() {
      const now = clock();
      const live = { deletedAt: null };
      const since = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);
      since.setUTCHours(0, 0, 0, 0);

      const [
        totalEvents,
        upcomingEvents,
        soldOutEvents,
        seats,
        confirmed,
        cancelledBookings,
        byCategory,
        daily,
      ] = await Promise.all([
        db.event.count({ where: live }),
        db.event.count({ where: { ...live, startsAt: { gt: now } } }),
        db.event.count({ where: { ...live, startsAt: { gt: now }, seatsAvailable: 0 } }),
        db.event.aggregate({
          where: { ...live, startsAt: { gt: now } },
          _sum: { seatsAvailable: true, totalSeats: true },
        }),
        db.booking.aggregate({
          where: { status: 'CONFIRMED' },
          _sum: { tickets: true, totalPrice: true },
          _count: true,
        }),
        db.booking.count({ where: { status: 'CANCELLED' } }),
        db.$queryRaw<{ category: string; tickets: bigint }[]>`
            SELECT e.category::text AS category, COALESCE(SUM(b.tickets), 0) AS tickets
              FROM events e LEFT JOIN bookings b ON b.event_id = e.id AND b.status = 'CONFIRMED'
             WHERE e.deleted_at IS NULL
          GROUP BY e.category ORDER BY tickets DESC`,
        db.$queryRaw<{ day: Date; tickets: bigint; bookings: bigint }[]>`
            SELECT date_trunc('day', booked_at AT TIME ZONE 'Asia/Kolkata') AS day,
                   SUM(tickets) AS tickets, COUNT(*) AS bookings
              FROM bookings WHERE booked_at >= ${since} AND status = 'CONFIRMED'
          GROUP BY 1 ORDER BY 1`,
      ]);

      const upcomingTotal = seats._sum.totalSeats ?? 0;
      const upcomingAvailable = seats._sum.seatsAvailable ?? 0;
      return {
        totalEvents,
        upcomingEvents,
        pastEvents: totalEvents - upcomingEvents,
        soldOutEvents,
        availableSeats: upcomingAvailable,
        upcomingCapacity: upcomingTotal,
        utilization: upcomingTotal === 0 ? 0 : (upcomingTotal - upcomingAvailable) / upcomingTotal,
        confirmedBookings: confirmed._count,
        confirmedTickets: confirmed._sum.tickets ?? 0,
        cancelledBookings,
        confirmedBookingValue: Number(confirmed._sum.totalPrice ?? 0),
        ticketsByCategory: byCategory.map((r) => ({
          category: r.category,
          tickets: Number(r.tickets),
        })),
        bookingsByDay: daily.map((r) => ({
          day: r.day.toISOString().slice(0, 10),
          tickets: Number(r.tickets),
          bookings: Number(r.bookings),
        })),
      };
    },

    async listEvents(q: AdminEventsInput) {
      const now = clock();
      const where: Prisma.EventWhereInput = {
        deletedAt: null,
        ...(q.status === 'upcoming' && { startsAt: { gt: now } }),
        ...(q.status === 'past' && { startsAt: { lte: now } }),
        ...(q.category && { category: q.category }),
        ...(q.q && {
          OR: [
            { name: { contains: q.q, mode: 'insensitive' } },
            { venue: { contains: q.q, mode: 'insensitive' } },
            { eventCode: { contains: q.q, mode: 'insensitive' } },
          ],
        }),
      };
      const [total, rows] = await db.$transaction([
        db.event.count({ where }),
        db.event.findMany({
          where,
          orderBy: [{ [q.sortBy]: q.sortOrder }, { id: 'asc' }],
          skip: (q.page - 1) * q.limit,
          take: q.limit,
        }),
      ]);
      const sold = await db.booking.groupBy({
        by: ['eventId'],
        where: { status: 'CONFIRMED', eventId: { in: rows.map((r) => r.id) } },
        _sum: { tickets: true },
        _count: true,
      });
      const soldBy = new Map(sold.map((s) => [s.eventId, s]));
      return {
        items: rows.map((e) => ({
          ...presentEvent(e, now),
          confirmedTickets: soldBy.get(e.id)?._sum.tickets ?? 0,
          confirmedBookings: soldBy.get(e.id)?._count ?? 0,
        })),
        pagination: paginate(q.page, q.limit, total),
      };
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
