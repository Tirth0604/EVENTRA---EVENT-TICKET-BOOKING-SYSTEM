import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { DAY, createEvent, inFuture } from '../fixtures/events.js';

const app = buildTestApp();
type U = Awaited<ReturnType<typeof createUser>>;
let admin: U;
let user: U;
beforeEach(async () => {
  admin = await createUser({ role: 'ADMIN' });
  user = await createUser();
});

const put = (id: string, body: object, u: U = admin) =>
  request(app).put(`/api/events/${id}`).set(bearer(u.token)).send(body);
const del = (id: string, u: U = admin) =>
  request(app).delete(`/api/events/${id}`).set(bearer(u.token));
const addSeats = (id: string, body: unknown, u: U = admin) =>
  request(app)
    .post(`/api/events/${id}/add-seats`)
    .set(bearer(u.token))
    .send(body as object);
const book = (id: string, tickets: number, u: U = user) =>
  request(app).post(`/api/events/${id}/book`).set(bearer(u.token)).send({ tickets });

describe('PUT /api/events/:id', () => {
  it('updates editable fields', async () => {
    const e = await createEvent({ eventCode: 'OLD-1' });
    const startsAt = inFuture(30 * DAY).toISOString();
    const res = await put(e.id, {
      eventCode: 'new-1',
      name: 'Renamed Show',
      venue: 'New Venue',
      category: 'THEATRE',
      startsAt,
      ticketPrice: 75000,
      description: 'Updated',
      imageUrl: 'https://img.example.com/new.jpg',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.event).toMatchObject({
      eventCode: 'NEW-1',
      name: 'Renamed Show',
      venue: 'New Venue',
      category: 'THEATRE',
      startsAt,
      ticketPrice: 75000,
    });
  });

  it('supports partial updates and keeping its own code', async () => {
    const e = await createEvent({ eventCode: 'KEEP-1', name: 'Original' });
    const res = await put(e.id, { eventCode: 'keep-1', ticketPrice: 1000 });
    expect(res.status).toBe(200);
    expect(res.body.data.event).toMatchObject({
      eventCode: 'KEEP-1',
      name: 'Original',
      ticketPrice: 1000,
    });
  });

  it('rejects a code that belongs to another event with 409', async () => {
    await createEvent({ eventCode: 'TAKEN-1' });
    const e = await createEvent({ eventCode: 'MINE-1' });
    const res = await put(e.id, { eventCode: 'taken-1' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
  });

  it('keeps existing booking totals when the price changes', async () => {
    const e = await createEvent({ ticketPrice: 50000 });
    await book(e.id, 2).expect(201);
    await put(e.id, { ticketPrice: 99900 }).expect(200);
    expect(await testDb.booking.findFirstOrThrow()).toMatchObject({
      unitTicketPrice: 50000,
      totalPrice: 100000n,
    });
  });

  it.each([
    ['totalSeats', { totalSeats: 500 }],
    ['seatsAvailable', { seatsAvailable: 500 }],
  ])('rejects inventory changes via %s (use add-seats)', async (_l, body) => {
    const e = await createEvent();
    const res = await put(e.id, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['empty body', {}],
    ['negative price', { ticketPrice: -5 }],
    ['bad category', { category: 'NOPE' }],
    ['bad date', { startsAt: 'tomorrow' }],
  ])('rejects invalid data: %s', async (_l, body) => {
    const e = await createEvent();
    expect((await put(e.id, body)).status).toBe(400);
  });

  it('allows future rescheduling but not moving an event with confirmed bookings into the past', async () => {
    const e = await createEvent();
    await book(e.id, 1).expect(201);
    await put(e.id, { startsAt: inFuture(60 * DAY).toISOString() }).expect(200);
    const res = await put(e.id, { startsAt: new Date(Date.now() - DAY).toISOString() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESCHEDULE_NOT_ALLOWED');
  });

  it('returns 404 for unknown events and 403 for regular users', async () => {
    expect(
      (await put('00000000-0000-4000-8000-000000000000', { name: 'Xyz' })).body.error.code,
    ).toBe('EVENT_NOT_FOUND');
    const e = await createEvent();
    expect((await put(e.id, { name: 'Hacked' }, user)).status).toBe(403);
  });
});

describe('DELETE /api/events/:id', () => {
  it('soft-deletes an event without bookings; it disappears and cannot be booked', async () => {
    const e = await createEvent();
    const res = await del(e.id);
    expect(res.status).toBe(200);
    expect(
      (await testDb.event.findUniqueOrThrow({ where: { id: e.id } })).deletedAt,
    ).toBeInstanceOf(Date);
    expect((await request(app).get(`/api/events/${e.id}`).set(bearer(user.token))).status).toBe(
      404,
    );
    expect((await book(e.id, 1)).status).toBe(404);
  });

  it('refuses to delete an event with confirmed bookings (409)', async () => {
    const e = await createEvent();
    await book(e.id, 1).expect(201);
    const res = await del(e.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_HAS_ACTIVE_BOOKINGS');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: e.id } })).deletedAt).toBeNull();
  });

  it('deletes once bookings are cancelled and keeps the cancelled history visible', async () => {
    const e = await createEvent({ name: 'Short-lived' });
    const b = (await book(e.id, 2)).body.data.booking;
    await request(app).post(`/api/bookings/${b.id}/cancel`).set(bearer(user.token)).expect(200);
    await del(e.id).expect(200);
    const mine = await request(app).get('/api/bookings/me').set(bearer(user.token));
    expect(mine.body.data.items[0]).toMatchObject({
      id: b.id,
      status: 'CANCELLED',
      event: { name: 'Short-lived', isDeleted: true },
    });
  });

  it('returns 404 for unknown/already deleted events and 403 for users', async () => {
    const e = await createEvent();
    expect((await del(e.id, user)).status).toBe(403);
    await del(e.id).expect(200);
    expect((await del(e.id)).body.error.code).toBe('EVENT_NOT_FOUND');
  });
});

describe('POST /api/events/:id/add-seats', () => {
  it('increases total and available seats', async () => {
    const e = await createEvent({ totalSeats: 100, seatsAvailable: 40 });
    const res = await addSeats(e.id, { seats: 50 });
    expect(res.status).toBe(200);
    expect(res.body.data.event).toMatchObject({ totalSeats: 150, seatsAvailable: 90 });
  });

  it('re-opens a sold-out event', async () => {
    const e = await createEvent({ totalSeats: 10, seatsAvailable: 0 });
    const res = await addSeats(e.id, { seats: 5 });
    expect(res.body.data.event).toMatchObject({
      seatsAvailable: 5,
      status: 'LIMITED',
      isBookable: true,
    });
  });

  it.each([
    ['zero', { seats: 0 }],
    ['negative', { seats: -1 }],
    ['decimal', { seats: 1.5 }],
    ['string', { seats: '10' }],
    ['missing', {}],
    ['overflow', { seats: 2 ** 31 }],
  ])('rejects %s with 400 INVALID_SEAT_QUANTITY', async (_l, body) => {
    const e = await createEvent();
    const res = await addSeats(e.id, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SEAT_QUANTITY');
  });

  it('rejects additions beyond the per-event seat cap (overflow guard)', async () => {
    const e = await createEvent({ totalSeats: 999_990 });
    const res = await addSeats(e.id, { seats: 11 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SEAT_QUANTITY');
    expect((await testDb.event.findUniqueOrThrow({ where: { id: e.id } })).totalSeats).toBe(
      999_990,
    );
  });

  it('returns 404 for unknown events and 403 for users', async () => {
    expect((await addSeats('00000000-0000-4000-8000-000000000000', { seats: 1 })).status).toBe(404);
    const e = await createEvent();
    expect((await addSeats(e.id, { seats: 1 }, user)).status).toBe(403);
  });

  it('handles concurrent additions and bookings without losing updates', async () => {
    const e = await createEvent({ totalSeats: 10 });
    await Promise.all([
      ...Array.from({ length: 10 }, () => addSeats(e.id, { seats: 5 })),
      ...Array.from({ length: 10 }, () => book(e.id, 2)),
    ]);
    const ev = await testDb.event.findUniqueOrThrow({ where: { id: e.id } });
    const sold = await testDb.booking.aggregate({
      where: { eventId: e.id, status: 'CONFIRMED' },
      _sum: { tickets: true },
    });
    expect(ev.totalSeats).toBe(60);
    expect(ev.seatsAvailable).toBe(60 - (sold._sum.tickets ?? 0));
  });
});

describe('admin dashboard endpoints', () => {
  it('GET /api/admin/stats returns real aggregates', async () => {
    const a = await createEvent({ totalSeats: 10, ticketPrice: 10000 });
    await createEvent({ totalSeats: 5, seatsAvailable: 0 });
    await createEvent({ startsAt: new Date(Date.now() - DAY) });
    await createEvent({ deletedAt: new Date() });
    const b1 = (await book(a.id, 2)).body.data.booking;
    await book(a.id, 3).expect(201);
    await request(app).post(`/api/bookings/${b1.id}/cancel`).set(bearer(user.token)).expect(200);

    const res = await request(app).get('/api/admin/stats').set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalEvents: 3,
      upcomingEvents: 2,
      pastEvents: 1,
      soldOutEvents: 1,
      confirmedTickets: 3,
      cancelledBookings: 1,
      confirmedBookingValue: 30000,
    });
    expect((await request(app).get('/api/admin/stats').set(bearer(user.token))).status).toBe(403);
  });

  it('GET /api/admin/events lists past and upcoming events with search', async () => {
    await createEvent({ name: 'Past Gig', startsAt: new Date(Date.now() - DAY) });
    await createEvent({ name: 'Future Gig' });
    await createEvent({ name: 'Gone', deletedAt: new Date() });
    const res = await request(app).get('/api/admin/events?q=gig').set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((e: { name: string }) => e.name).sort()).toEqual([
      'Future Gig',
      'Past Gig',
    ]);
    expect(res.body.data.items[0]).toHaveProperty('confirmedTickets');
    expect((await request(app).get('/api/admin/events').set(bearer(user.token))).status).toBe(403);
  });
});
