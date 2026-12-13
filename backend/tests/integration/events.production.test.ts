import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { DAY, createEvent, eventInput, inFuture } from '../fixtures/events.js';
import { memoryMailer } from '../fixtures/mail.js';

const app = buildTestApp();
const { outbox, flush } = memoryMailer();
type U = Awaited<ReturnType<typeof createUser>>;
let admin: U;
let user: U;
beforeEach(async () => {
  outbox.splice(0);
  admin = await createUser({ role: 'ADMIN' });
  user = await createUser();
});
const as = (u: U) => ({ get: (url: string) => request(app).get(url).set(bearer(u.token)) });

describe('structured city', () => {
  it('requires a city when creating an event and normalises its spelling', async () => {
    const missing = await request(app)
      .post('/api/events')
      .set(bearer(admin.token))
      .send({ ...eventInput(), city: undefined });
    expect(missing.status).toBe(400);

    const res = await request(app)
      .post('/api/events')
      .set(bearer(admin.token))
      .send(eventInput({ venue: 'CIDCO Hall', city: '  navi   MUMBAI ' }));
    expect(res.status).toBe(201);
    expect(res.body.data.event.city).toBe('Navi Mumbai');
  });

  it('finds an event by city even when the venue text does not mention it', async () => {
    await createEvent({ name: 'Hidden City', venue: 'The Courtyard', city: 'Pune' });
    const res = await as(user).get('/api/events/search?city=pune');
    expect(res.body.data.items.map((e: { name: string }) => e.name)).toEqual(['Hidden City']);
  });

  it('admins can change the city', async () => {
    const event = await createEvent({ city: 'Pune' });
    const res = await request(app)
      .put(`/api/events/${event.id}`)
      .set(bearer(admin.token))
      .send({ city: 'goa' });
    expect(res.body.data.event.city).toBe('Goa');
  });
});

describe('calendar dates in search filters', () => {
  it.each([
    ['startDate=2027-02-30'],
    ['startDate=2027-02-29'],
    ['endDate=2026-13-01'],
    ['startDate=2026-04-31'],
    ['startDate=2027-02-30T10:00:00%2B05:30'],
    ['startDate=not-a-date'],
  ])('rejects the impossible date in %s', async (qs) => {
    const res = await as(user).get(`/api/events/search?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('accepts a real leap day', async () => {
    await as(user).get('/api/events/search?startDate=2028-02-29&endDate=2028-02-29').expect(200);
  });
});

describe('event change notifications', () => {
  it('emails confirmed ticket holders, and only them, when the date or venue changes', async () => {
    const event = await createEvent({ name: 'Moved Show', startsAt: inFuture(5 * DAY) });
    const keeper = await createUser({ email: 'keeper@example.com' });
    const leaver = await createUser({ email: 'leaver@example.com' });
    await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(bearer(keeper.token))
      .send({ tickets: 1 })
      .expect(201);
    const b = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(bearer(leaver.token))
      .send({ tickets: 1 });
    await request(app)
      .post(`/api/bookings/${b.body.data.booking.id}/cancel`)
      .set(bearer(leaver.token))
      .expect(200);
    await flush();
    outbox.splice(0);

    await request(app)
      .put(`/api/events/${event.id}`)
      .set(bearer(admin.token))
      .send({ startsAt: inFuture(9 * DAY).toISOString() })
      .expect(200);
    await flush();
    expect(outbox.map((m) => m.to)).toEqual(['keeper@example.com']);
    expect(outbox[0]!.subject).toMatch(/changed/i);
    expect(outbox[0]!.text).toContain('Moved Show');
  });

  it('sends one email per person, listing every affected booking, not one per booking', async () => {
    const event = await createEvent({ name: 'Twice Booked', startsAt: inFuture(5 * DAY) });
    const fan = await createUser({ email: 'fan@example.com' });
    const refs: string[] = [];
    for (const tickets of [1, 2]) {
      const r = await request(app).post(`/api/events/${event.id}/book`).set(bearer(fan.token)).send({ tickets }).expect(201);
      refs.push(r.body.data.booking.bookingReference);
    }
    await flush();
    outbox.splice(0);

    await request(app)
      .put(`/api/events/${event.id}`)
      .set(bearer(admin.token))
      .send({ venue: 'New Hall' })
      .expect(200);
    await flush();
    expect(outbox.map((m) => m.to)).toEqual(['fan@example.com']);
    for (const ref of refs) {
      expect(outbox[0]!.text).toContain(ref);
      expect(outbox[0]!.html).toContain(ref);
    }
    // copy reads as one sentence in both parts
    expect(outbox[0]!.html).toContain('If the new details don&#39;t work for you, you can cancel');
  });

  it('does not email anyone for changes that do not affect attendance', async () => {
    const event = await createEvent();
    await request(app)
      .post(`/api/events/${event.id}/book`)
      .set(bearer(user.token))
      .send({ tickets: 1 })
      .expect(201);
    await flush();
    outbox.splice(0);
    await request(app)
      .put(`/api/events/${event.id}`)
      .set(bearer(admin.token))
      .send({ description: 'Now with more details.' })
      .expect(200);
    await flush();
    expect(outbox).toHaveLength(0);
  });
});

describe('admin audit trail', () => {
  it('records who created, edited, added seats to and deleted an event, with the changes', async () => {
    const created = await request(app)
      .post('/api/events')
      .set(bearer(admin.token))
      .send(eventInput({ name: 'Audited', ticketPrice: 50000 }));
    const id = created.body.data.event.id as string;
    await request(app)
      .put(`/api/events/${id}`)
      .set(bearer(admin.token))
      .send({ ticketPrice: 60000 })
      .expect(200);
    await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set(bearer(admin.token))
      .send({ seats: 5 })
      .expect(200);
    await request(app).delete(`/api/events/${id}`).set(bearer(admin.token)).expect(200);

    const res = await as(admin).get(`/api/admin/events/${id}/audit`);
    expect(res.status).toBe(200);
    const entries = res.body.data.entries as {
      action: string;
      actor: { email: string };
      changes: Record<string, unknown>;
    }[];
    expect(entries.map((e) => e.action)).toEqual([
      'EVENT_DELETED',
      'SEATS_ADDED',
      'EVENT_UPDATED',
      'EVENT_CREATED',
    ]);
    expect(entries.every((e) => e.actor.email === admin.user.email)).toBe(true);
    expect(entries[2]!.changes).toEqual({ ticketPrice: { from: 50000, to: 60000 } });
    expect(entries[1]!.changes).toMatchObject({ seats: 5, totalSeats: { from: 100, to: 105 } });
  });

  it('is admin-only', async () => {
    const event = await createEvent();
    await as(user).get(`/api/admin/events/${event.id}/audit`).expect(403);
  });

  it('a failed edit leaves no audit entry', async () => {
    const event = await createEvent();
    await request(app)
      .put(`/api/events/${event.id}`)
      .set(bearer(admin.token))
      .send({ startsAt: 'yesterday' })
      .expect(400);
    expect(await testDb.auditLog.count()).toBe(0);
  });
});
