import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, fixedClock } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { HOUR, createEvent } from '../fixtures/events.js';

const app = buildTestApp();
let token: string;
let userId: string;
beforeEach(async () => {
  const u = await createUser();
  token = u.token;
  userId = u.user.id;
});

const book = (eventId: string, body: unknown, t = token, a = app) =>
  request(a)
    .post(`/api/events/${eventId}/book`)
    .set(bearer(t))
    .send(body as object);
const seatsOf = async (id: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id } })).seatsAvailable;

describe('POST /api/events/:id/book', () => {
  it('books 3 tickets at ₹500: total ₹1,500, 7 seats remain, CONFIRMED', async () => {
    const event = await createEvent({ ticketPrice: 50000, totalSeats: 10 });
    const res = await book(event.id, { tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.message).toBe('Booking confirmed successfully');
    expect(res.body.data.booking).toMatchObject({
      tickets: 3,
      unitTicketPrice: 50000,
      totalPrice: 150000,
      status: 'CONFIRMED',
      event: { id: event.id, name: event.name, seatsAvailable: 7 },
    });
    expect(res.body.data.booking.bookingReference).toMatch(/^EVN-[A-Z0-9]{8}$/);
    expect(await seatsOf(event.id)).toBe(7);

    const stored = await testDb.booking.findFirstOrThrow({ where: { eventId: event.id } });
    expect(stored).toMatchObject({
      userId,
      tickets: 3,
      totalPrice: 150000n, // stored as BIGINT
      unitTicketPrice: 50000,
      status: 'CONFIRMED',
    });
    expect(stored.bookedAt).toBeInstanceOf(Date);
  });

  it('books a single ticket and can book all remaining tickets', async () => {
    const event = await createEvent({ totalSeats: 5 });
    await book(event.id, { tickets: 1 }).expect(201);
    await book(event.id, { tickets: 4 }).expect(201);
    expect(await seatsOf(event.id)).toBe(0);
  });

  it('rejects quantities above availability with 409 INSUFFICIENT_SEATS and changes nothing', async () => {
    const event = await createEvent({ totalSeats: 10, seatsAvailable: 3 });
    const res = await book(event.id, { tickets: 4 });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 tickets are currently available.',
      details: { seatsAvailable: 3 },
    });
    expect(await seatsOf(event.id)).toBe(3);
    expect(await testDb.booking.count()).toBe(0);
  });

  it('rejects booking a sold-out event', async () => {
    const event = await createEvent({ totalSeats: 10, seatsAvailable: 0 });
    const res = await book(event.id, { tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');
  });

  it.each([
    ['zero', { tickets: 0 }],
    ['negative', { tickets: -2 }],
    ['fractional', { tickets: 1.5 }],
    ['string', { tickets: '2' }],
    ['null', { tickets: null }],
    ['missing', {}],
    ['above the largest possible event', { tickets: 1_000_001 }],
    ['integer overflow', { tickets: 2 ** 31 }],
    ['unsafe integer', { tickets: Number.MAX_SAFE_INTEGER + 2 }],
  ])(
    'rejects %s quantity with 400 INVALID_TICKET_QUANTITY without touching seats',
    async (_l, body) => {
      const event = await createEvent({ totalSeats: 50 });
      const res = await book(event.id, body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_TICKET_QUANTITY');
      expect(await seatsOf(event.id)).toBe(50);
      expect(await testDb.booking.count()).toBe(0);
    },
  );

  it('ignores client-supplied prices, totals, status and user ids (rejects unknown fields)', async () => {
    const event = await createEvent({ ticketPrice: 50000 });
    const other = await createUser();
    const res = await book(event.id, {
      tickets: 1,
      totalPrice: 1,
      ticketPrice: 1,
      status: 'CANCELLED',
      userId: other.user.id,
    });
    expect(res.status).toBe(400);
    expect(await testDb.booking.count()).toBe(0);
  });

  it('returns 404 for unknown, malformed and deleted events', async () => {
    const deleted = await createEvent({ deletedAt: new Date() });
    for (const id of ['00000000-0000-4000-8000-000000000000', 'nope', deleted.id]) {
      const res = await book(id, { tickets: 1 });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('EVENT_NOT_FOUND');
    }
  });

  it('rejects past events with 409 EVENT_ALREADY_STARTED', async () => {
    const event = await createEvent({ startsAt: new Date(Date.now() - HOUR) });
    const res = await book(event.id, { tickets: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(await seatsOf(event.id)).toBe(event.seatsAvailable);
  });

  it('enforces the exact start-time boundary (bookable 1ms before, not at start)', async () => {
    const startsAt = new Date('2099-06-01T18:00:00.000Z');
    const event = await createEvent({ startsAt, totalSeats: 10 });
    const time = fixedClock(new Date(startsAt.getTime() - 1));
    const timedApp = buildTestApp({ clock: time.clock });

    await book(event.id, { tickets: 1 }, token, timedApp).expect(201);
    time.set(startsAt);
    const atStart = await book(event.id, { tickets: 1 }, token, timedApp);
    expect(atStart.status).toBe(409);
    expect(atStart.body.error.code).toBe('EVENT_ALREADY_STARTED');
    expect(await seatsOf(event.id)).toBe(9);
  });

  it('snapshots the unit price at booking time', async () => {
    const event = await createEvent({ ticketPrice: 40000 });
    await book(event.id, { tickets: 2 }).expect(201);
    await testDb.event.update({ where: { id: event.id }, data: { ticketPrice: 99900 } });
    const stored = await testDb.booking.findFirstOrThrow();
    expect(stored).toMatchObject({ unitTicketPrice: 40000, totalPrice: 80000n });
  });

  it('requires authentication', async () => {
    const event = await createEvent();
    expect(
      (await request(app).post(`/api/events/${event.id}/book`).send({ tickets: 1 })).status,
    ).toBe(401);
  });

  it('allows admins to book too (any authenticated user)', async () => {
    const event = await createEvent();
    const admin = await createUser({ role: 'ADMIN' });
    await book(event.id, { tickets: 1 }, admin.token).expect(201);
  });
});
