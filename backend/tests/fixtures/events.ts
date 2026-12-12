import type { EventCategory, Prisma } from '@prisma/client';
import { testDb } from './db.js';

let seq = 0;
export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

export function inFuture(ms = 7 * DAY, from = new Date()) {
  return new Date(from.getTime() + ms);
}

export function eventInput(overrides: Record<string, unknown> = {}) {
  seq += 1;
  return {
    eventCode: `EVT-${String(seq).padStart(4, '0')}`,
    name: `Test Event ${seq}`,
    venue: 'NSCI Dome, Mumbai',
    city: 'Mumbai',
    category: 'CONCERT',
    startsAt: inFuture().toISOString(),
    ticketPrice: 50000,
    totalSeats: 100,
    description: 'A night to remember.',
    imageUrl: 'https://images.example.com/poster.jpg',
    ...overrides,
  };
}

export async function createEvent(
  overrides: Partial<Prisma.EventUncheckedCreateInput> & { category?: EventCategory } = {},
) {
  seq += 1;
  const totalSeats = overrides.totalSeats ?? 100;
  return testDb.event.create({
    data: {
      eventCode: `SEED-${String(seq).padStart(4, '0')}`,
      name: `Seeded Event ${seq}`,
      venue: 'Jio World Centre, Mumbai',
      city: 'Mumbai',
      category: 'CONCERT',
      startsAt: inFuture(),
      ticketPrice: 50000,
      totalSeats,
      seatsAvailable: overrides.seatsAvailable ?? totalSeats,
      ...overrides,
    },
  });
}
