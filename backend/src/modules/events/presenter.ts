import type { Event } from '@prisma/client';

export type EventStatus = 'AVAILABLE' | 'LIMITED' | 'SOLD_OUT' | 'ENDED';

/** "Limited" = 10% or fewer seats left (at least when ≤ 10 seats remain). */
export function eventStatus(
  e: Pick<Event, 'startsAt' | 'seatsAvailable' | 'totalSeats'>,
  now: Date,
): EventStatus {
  if (e.startsAt.getTime() <= now.getTime()) return 'ENDED';
  if (e.seatsAvailable === 0) return 'SOLD_OUT';
  if (e.seatsAvailable <= Math.max(10, Math.floor(e.totalSeats * 0.1))) return 'LIMITED';
  return 'AVAILABLE';
}

export function presentEvent(e: Event, now: Date) {
  const status = eventStatus(e, now);
  return {
    id: e.id,
    eventCode: e.eventCode,
    name: e.name,
    description: e.description,
    venue: e.venue,
    city: e.city,
    category: e.category,
    startsAt: e.startsAt.toISOString(),
    ticketPrice: e.ticketPrice,
    totalSeats: e.totalSeats,
    seatsAvailable: e.seatsAvailable,
    imageUrl: e.imageUrl,
    status,
    isBookable: status === 'AVAILABLE' || status === 'LIMITED',
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export type EventDto = ReturnType<typeof presentEvent>;
