import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { createEvent } from '../fixtures/events.js';
import { memoryMailer } from '../fixtures/mail.js';

const app = buildTestApp();
const { outbox, flush } = memoryMailer();
type U = Awaited<ReturnType<typeof createUser>>;
let user: U;
beforeEach(async () => {
  outbox.splice(0);
  user = await createUser({ email: 'priya@example.com', name: 'Priya' });
});

const book = (eventId: string, body: object, opts: { key?: string; u?: U } = {}) => {
  const req = request(app)
    .post(`/api/events/${eventId}/book`)
    .set(bearer((opts.u ?? user).token));
  if (opts.key) req.set('Idempotency-Key', opts.key);
  return req.send(body);
};
const seatsOf = async (id: string) =>
  (await testDb.event.findUniqueOrThrow({ where: { id } })).seatsAvailable;

describe('ticket quantity: limited only by available inventory', () => {
  it('books 21 tickets when 30 seats are available', async () => {
    const event = await createEvent({ totalSeats: 30, ticketPrice: 50000 });
    const res = await book(event.id, { tickets: 21 });
    expect(res.status).toBe(201);
    expect(res.body.data.booking).toMatchObject({ tickets: 21, totalPrice: 21 * 50000 });
    expect(await seatsOf(event.id)).toBe(9);
  });

  it('books the whole inventory of the largest, most expensive event without overflowing the total', async () => {
    const event = await createEvent({ totalSeats: 1_000_000, ticketPrice: 10_000_000 });
    const res = await book(event.id, { tickets: 1_000_000 });
    expect(res.status).toBe(201);
    expect(res.body.data.booking.totalPrice).toBe(10_000_000 * 1_000_000); // ₹1,000 crore in paise
    expect(await seatsOf(event.id)).toBe(0);
  });

  it('still rejects more tickets than are available', async () => {
    const event = await createEvent({ totalSeats: 30 });
    const res = await book(event.id, { tickets: 31 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');
  });
});

describe('Idempotency-Key', () => {
  it('a retried request returns the original booking instead of booking twice', async () => {
    const event = await createEvent({ totalSeats: 10 });
    const first = await book(event.id, { tickets: 2 }, { key: 'retry-key-0001' });
    const retry = await book(event.id, { tickets: 2 }, { key: 'retry-key-0001' });
    expect(first.status).toBe(201);
    expect(retry.status).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body.data.booking.id).toBe(first.body.data.booking.id);
    expect(await seatsOf(event.id)).toBe(8);
    expect(await testDb.booking.count()).toBe(1);
  });

  it('simultaneous duplicate submissions (double click) create exactly one booking', async () => {
    const event = await createEvent({ totalSeats: 10 });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => book(event.id, { tickets: 1 }, { key: 'double-click-01' })),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.data.booking.id)).size).toBe(1);
    expect(await seatsOf(event.id)).toBe(9);
  });

  it('reusing a key for a different request is refused', async () => {
    const event = await createEvent({ totalSeats: 10 });
    await book(event.id, { tickets: 1 }, { key: 'reused-key-001' }).expect(201);
    const res = await book(event.id, { tickets: 3 }, { key: 'reused-key-001' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await seatsOf(event.id)).toBe(9);
  });

  it('keys are scoped to the user', async () => {
    const event = await createEvent({ totalSeats: 10 });
    const other = await createUser();
    await book(event.id, { tickets: 1 }, { key: 'shared-key-0001' }).expect(201);
    await book(event.id, { tickets: 1 }, { key: 'shared-key-0001', u: other }).expect(201);
    expect(await testDb.booking.count()).toBe(2);
  });

  it('a failed attempt does not burn the key', async () => {
    const event = await createEvent({ totalSeats: 2 });
    await book(event.id, { tickets: 5 }, { key: 'after-failure-1' }).expect(409);
    await book(event.id, { tickets: 2 }, { key: 'after-failure-1' }).expect(201);
  });

  it('rejects malformed keys', async () => {
    const event = await createEvent();
    const res = await book(event.id, { tickets: 1 }, { key: 'no spaces!' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('price confirmation', () => {
  it('refuses to book when the price changed since the customer reviewed it, and says the new price', async () => {
    const event = await createEvent({ ticketPrice: 60000, totalSeats: 10 });
    const res = await book(event.id, { tickets: 2, expectedUnitPrice: 50000 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PRICE_CHANGED');
    expect(res.body.error.details).toMatchObject({ unitPrice: 60000 });
    expect(await seatsOf(event.id)).toBe(10);
  });

  it('books at the server price when the reviewed price still matches', async () => {
    const event = await createEvent({ ticketPrice: 50000 });
    const res = await book(event.id, { tickets: 2, expectedUnitPrice: 50000 });
    expect(res.status).toBe(201);
    expect(res.body.data.booking).toMatchObject({ unitTicketPrice: 50000, totalPrice: 100000 });
  });
});

describe('booking emails', () => {
  it('sends a confirmation with the event, reference, tickets, total and cancellation terms', async () => {
    const event = await createEvent({
      name: 'Monsoon Jazz',
      venue: 'Blue Frog',
      city: 'Mumbai',
      ticketPrice: 49900,
    });
    const res = await book(event.id, { tickets: 2 });
    await flush();
    const mail = outbox.find((m) => m.to === 'priya@example.com')!;
    expect(mail.subject).toMatch(/confirmed/i);
    expect(mail.text).toContain(res.body.data.booking.bookingReference);
    expect(mail.text).toContain('Monsoon Jazz');
    expect(mail.text).toContain('Blue Frog, Mumbai');
    expect(mail.text).toMatch(/2 tickets/);
    expect(mail.text).toContain('₹998');
    expect(mail.text).toMatch(/cancel.*before the event starts/i);
    expect(mail.text).toMatch(/no payment/i);
  });

  it('sends a cancellation confirmation', async () => {
    const event = await createEvent({ name: 'Cancel Me' });
    const booking = (await book(event.id, { tickets: 1 })).body.data.booking;
    await request(app)
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .expect(200);
    await flush();
    expect(
      outbox.some((m) => /cancelled/i.test(m.subject) && m.text.includes(booking.bookingReference)),
    ).toBe(true);
  });
});
