import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, fixedClock } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { DAY, HOUR, createEvent, inFuture } from '../fixtures/events.js';

const app = buildTestApp();
type U = Awaited<ReturnType<typeof createUser>>;
let alice: U;
let bob: U;
beforeEach(async () => {
  alice = await createUser({ name: 'Alice' });
  bob = await createUser({ name: 'Bob' });
});

const book = async (eventId: string, tickets: number, u: U = alice, a = app) =>
  (
    await request(a)
      .post(`/api/events/${eventId}/book`)
      .set(bearer(u.token))
      .send({ tickets })
      .expect(201)
  ).body.data.booking;
const cancel = (id: string, u: U = alice, a = app) =>
  request(a).post(`/api/bookings/${id}/cancel`).set(bearer(u.token));
const seatsOf = async (id: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id } })).seatsAvailable;

describe('GET /api/bookings/me', () => {
  it("returns only the caller's bookings with event details and eligibility", async () => {
    const e1 = await createEvent({
      name: 'Alpha',
      ticketPrice: 30000,
      imageUrl: 'https://img.example.com/a.jpg',
    });
    const e2 = await createEvent({ name: 'Beta' });
    const mine = await book(e1.id, 2);
    await book(e2.id, 1, bob);

    const res = await request(app).get('/api/bookings/me').set(bearer(alice.token));
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.items[0]).toMatchObject({
      id: mine.id,
      bookingReference: mine.bookingReference,
      tickets: 2,
      unitTicketPrice: 30000,
      totalPrice: 60000,
      status: 'CONFIRMED',
      canCancel: true,
      bookedAt: expect.any(String),
      event: {
        name: 'Alpha',
        eventCode: e1.eventCode,
        venue: e1.venue,
        imageUrl: 'https://img.example.com/a.jpg',
      },
    });
  });

  it('returns an empty history', async () => {
    const res = await request(app).get('/api/bookings/me').set(bearer(alice.token));
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.pagination.total).toBe(0);
  });

  it('filters by scope (upcoming / past / cancelled) and sorts by booking date desc', async () => {
    const time = fixedClock(new Date());
    const timed = buildTestApp({ clock: time.clock });
    const soon = await createEvent({ name: 'Soon', startsAt: inFuture(2 * HOUR) });
    const later = await createEvent({ name: 'Later', startsAt: inFuture(5 * DAY) });
    const first = await book(soon.id, 1, alice, timed);
    time.set(new Date(time.clock().getTime() + 1000));
    const second = await book(later.id, 1, alice, timed);
    time.set(new Date(time.clock().getTime() + 1000));
    const third = await book(later.id, 1, alice, timed);
    await cancel(third.id, alice, timed).expect(200);

    const scoped = async (scope: string) =>
      (
        await request(timed).get(`/api/bookings/me?scope=${scope}`).set(bearer(alice.token))
      ).body.data.items.map((b: { id: string }) => b.id);

    expect(await scoped('all')).toEqual([third.id, second.id, first.id]);
    expect(await scoped('upcoming')).toEqual([second.id, first.id]);
    expect(await scoped('cancelled')).toEqual([third.id]);

    time.set(new Date(soon.startsAt.getTime() + HOUR)); // "soon" is now in the past
    expect(await scoped('past')).toEqual([first.id]);
    expect(await scoped('upcoming')).toEqual([second.id]);
  });

  it('paginates', async () => {
    const e = await createEvent();
    for (let i = 0; i < 3; i++) await book(e.id, 1);
    const res = await request(app).get('/api/bookings/me?limit=2&page=2').set(bearer(alice.token));
    expect(res.body.data.items).toHaveLength(1);
    expect(res.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('preserves the historical price after the event price changes', async () => {
    const e = await createEvent({ ticketPrice: 20000 });
    await book(e.id, 3);
    await testDb.event.update({ where: { id: e.id }, data: { ticketPrice: 90000 } });
    const res = await request(app).get('/api/bookings/me').set(bearer(alice.token));
    expect(res.body.data.items[0]).toMatchObject({ unitTicketPrice: 20000, totalPrice: 60000 });
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('GET /api/bookings/:id', () => {
  it('returns the owner booking and hides other users bookings (404)', async () => {
    const e = await createEvent();
    const b = await book(e.id, 1);
    expect((await request(app).get(`/api/bookings/${b.id}`).set(bearer(alice.token))).status).toBe(
      200,
    );
    const res = await request(app).get(`/api/bookings/${b.id}`).set(bearer(bob.token));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels: 10 → book 3 → 7 → cancel → 10, status CANCELLED, history kept', async () => {
    const e = await createEvent({ totalSeats: 10 });
    const b = await book(e.id, 3);
    expect(await seatsOf(e.id)).toBe(7);

    const res = await cancel(b.id);
    expect(res.status).toBe(200);
    expect(res.body.data.booking).toMatchObject({
      id: b.id,
      status: 'CANCELLED',
      canCancel: false,
      event: { seatsAvailable: 10 },
    });
    expect(res.body.data.booking.cancelledAt).toEqual(expect.any(String));
    expect(await seatsOf(e.id)).toBe(10);

    const stored = await testDb.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect(stored.status).toBe('CANCELLED');
    expect(stored.cancelledAt).toBeInstanceOf(Date);
    expect(stored.tickets).toBe(3);
  });

  it('rejects a second cancellation without changing inventory', async () => {
    const e = await createEvent({ totalSeats: 10 });
    const b = await book(e.id, 3);
    await cancel(b.id).expect(200);
    const again = await cancel(b.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect(await seatsOf(e.id)).toBe(10);
  });

  it('does not let another user cancel (404, booking untouched)', async () => {
    const e = await createEvent({ totalSeats: 10 });
    const b = await book(e.id, 2);
    const res = await cancel(b.id, bob);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BOOKING_NOT_FOUND');
    expect(await seatsOf(e.id)).toBe(8);
  });

  it('returns 404 for missing or malformed booking ids', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'nope']) {
      expect((await cancel(id)).body.error.code).toBe('BOOKING_NOT_FOUND');
    }
  });

  it('rejects cancellation once the event has started (exact boundary)', async () => {
    const startsAt = new Date('2099-08-01T12:00:00.000Z');
    const e = await createEvent({ startsAt, totalSeats: 10 });
    const time = fixedClock(new Date(startsAt.getTime() - DAY));
    const timed = buildTestApp({ clock: time.clock });
    const b1 = await book(e.id, 1, alice, timed);
    const b2 = await book(e.id, 1, alice, timed);

    time.set(new Date(startsAt.getTime() - 1));
    await cancel(b1.id, alice, timed).expect(200);

    time.set(startsAt);
    const res = await cancel(b2.id, alice, timed);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CANCELLATION_NOT_ALLOWED');
    expect(await seatsOf(e.id)).toBe(9);
  });

  it('requires authentication', async () => {
    expect((await request(app).post('/api/bookings/x/cancel')).status).toBe(401);
  });
});
