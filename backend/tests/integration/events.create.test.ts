import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { DAY, eventInput } from '../fixtures/events.js';

const app = buildTestApp();
let adminToken: string;
let userToken: string;

beforeEach(async () => {
  adminToken = (await createUser({ role: 'ADMIN' })).token;
  userToken = (await createUser()).token;
});

const post = (body: object, token = adminToken) =>
  request(app).post('/api/events').set(bearer(token)).send(body);

describe('POST /api/events', () => {
  it('lets an admin create an event with full seat availability', async () => {
    const input = eventInput({ eventCode: 'NEON-2026', ticketPrice: 49900, totalSeats: 250 });
    const res = await post(input);

    expect(res.status).toBe(201);
    expect(res.body.data.event).toMatchObject({
      eventCode: 'NEON-2026',
      name: input.name,
      venue: input.venue,
      category: 'CONCERT',
      ticketPrice: 49900,
      totalSeats: 250,
      seatsAvailable: 250,
      startsAt: input.startsAt,
      status: 'AVAILABLE',
    });
    expect(await testDb.event.count()).toBe(1);
  });

  it('normalises the event code (trim + upper-case)', async () => {
    const res = await post(eventInput({ eventCode: '  neon-2026 ' }));
    expect(res.status).toBe(201);
    expect(res.body.data.event.eventCode).toBe('NEON-2026');
  });

  it('rejects a duplicate event code case-insensitively with 409', async () => {
    await post(eventInput({ eventCode: 'NEON-2026' })).expect(201);
    const res = await post(eventInput({ eventCode: 'neon-2026' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
    expect(await testDb.event.count()).toBe(1);
  });

  it('enforces uniqueness under concurrent creation (database constraint)', async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () => post(eventInput({ eventCode: 'RACE-01' }))),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(await testDb.event.count({ where: { eventCode: 'RACE-01' } })).toBe(1);
  });

  it('returns 403 for a regular user and 401 when unauthenticated', async () => {
    expect((await post(eventInput(), userToken)).status).toBe(403);
    expect((await request(app).post('/api/events').send(eventInput())).status).toBe(401);
    expect(await testDb.event.count()).toBe(0);
  });

  it.each([
    ['missing name', { name: undefined }],
    ['missing venue', { venue: undefined }],
    ['missing eventCode', { eventCode: undefined }],
    ['invalid event code characters', { eventCode: 'BAD CODE!' }],
    ['invalid category', { category: 'KARAOKE' }],
    ['invalid date', { startsAt: 'next friday' }],
    ['date without timezone', { startsAt: '2030-01-01T10:00:00' }],
    ['negative price', { ticketPrice: -1 }],
    ['fractional price', { ticketPrice: 10.5 }],
    ['zero seats', { totalSeats: 0 }],
    ['negative seats', { totalSeats: -5 }],
    ['fractional seats', { totalSeats: 2.5 }],
    ['too many seats', { totalSeats: 1_000_001 }],
    ['string seats', { totalSeats: '100' }],
    ['non-http image url', { imageUrl: 'javascript:alert(1)' }],
    ['client-supplied seatsAvailable', { seatsAvailable: 5 }],
  ])('rejects %s with 400 VALIDATION_ERROR', async (_l, override) => {
    const res = await post(eventInput(override));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await testDb.event.count()).toBe(0);
  });

  it('rejects an event that starts in the past', async () => {
    const res = await post(eventInput({ startsAt: new Date(Date.now() - DAY).toISOString() }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows free events (price 0)', async () => {
    const res = await post(eventInput({ ticketPrice: 0 }));
    expect(res.status).toBe(201);
    expect(res.body.data.event.ticketPrice).toBe(0);
  });
});
