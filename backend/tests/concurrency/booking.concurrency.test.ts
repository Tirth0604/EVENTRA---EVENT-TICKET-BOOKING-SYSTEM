import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { createEvent } from '../fixtures/events.js';

const app = buildTestApp();
const book = (eventId: string, tickets: number, token: string) =>
  request(app).post(`/api/events/${eventId}/book`).set(bearer(token)).send({ tickets });

describe('concurrent booking (real PostgreSQL)', () => {
  it('two users racing for 4 of the last 5 seats: exactly one wins, 1 seat remains', async () => {
    const event = await createEvent({ totalSeats: 5 });
    const [a, b] = await Promise.all([createUser(), createUser()]);
    const results = await Promise.all([book(event.id, 4, a.token), book(event.id, 4, b.token)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('INSUFFICIENT_SEATS');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(
      1,
    );
    expect(await testDb.booking.count({ where: { eventId: event.id } })).toBe(1);
  });

  it('50 concurrent single-ticket requests for 10 seats: exactly 10 succeed, 0 seats, no oversell', async () => {
    const event = await createEvent({ totalSeats: 10 });
    const users = await Promise.all(Array.from({ length: 5 }, () => createUser()));
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => book(event.id, 1, users[i % users.length]!.token)),
    );

    const ok = results.filter((r) => r.status === 201).length;
    const rejected = results.filter((r) => r.status === 409).length;
    expect({ ok, rejected }).toEqual({ ok: 10, rejected: 40 });
    expect((await testDb.event.findUniqueOrThrow({ where: { id: event.id } })).seatsAvailable).toBe(
      0,
    );
    expect(await testDb.booking.count({ where: { eventId: event.id, status: 'CONFIRMED' } })).toBe(
      10,
    );
  });
});
