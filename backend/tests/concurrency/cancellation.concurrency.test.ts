import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { createEvent } from '../fixtures/events.js';

const app = buildTestApp();

describe('concurrent cancellation (real PostgreSQL)', () => {
  it('10 simultaneous cancels of one booking restore seats exactly once', async () => {
    const e = await createEvent({ totalSeats: 10 });
    const u = await createUser();
    const b = (
      await request(app).post(`/api/events/${e.id}/book`).set(bearer(u.token)).send({ tickets: 4 })
    ).body.data.booking;

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app).post(`/api/bookings/${b.id}/cancel`).set(bearer(u.token)),
      ),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect((await testDb.event.findUniqueOrThrow({ where: { id: e.id } })).seatsAvailable).toBe(10);
  });

  it('interleaved bookings and cancellations keep inventory consistent', async () => {
    const e = await createEvent({ totalSeats: 20 });
    const users = await Promise.all(Array.from({ length: 4 }, () => createUser()));
    const initial = await Promise.all(
      users.map((u) =>
        request(app).post(`/api/events/${e.id}/book`).set(bearer(u.token)).send({ tickets: 3 }),
      ),
    );
    const ops = [
      ...initial.map((r, i) =>
        request(app)
          .post(`/api/bookings/${r.body.data.booking.id}/cancel`)
          .set(bearer(users[i]!.token)),
      ),
      ...users.flatMap((u) =>
        [1, 2].map((n) =>
          request(app).post(`/api/events/${e.id}/book`).set(bearer(u.token)).send({ tickets: n }),
        ),
      ),
    ];
    await Promise.all(ops);

    const event = await testDb.event.findUniqueOrThrow({ where: { id: e.id } });
    const confirmed = await testDb.booking.aggregate({
      where: { eventId: e.id, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    expect(event.seatsAvailable).toBe(20 - (confirmed._sum.tickets ?? 0));
    expect(event.seatsAvailable).toBeGreaterThanOrEqual(0);
  });
});
