import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { DAY, HOUR, createEvent, inFuture } from '../fixtures/events.js';

const app = buildTestApp();
let token: string;
beforeEach(async () => {
  token = (await createUser()).token;
});
const get = (url: string) => request(app).get(url).set(bearer(token));

describe('GET /api/events (upcoming)', () => {
  it('returns only upcoming, non-deleted events sorted by start time, including sold-out ones', async () => {
    const later = await createEvent({ name: 'Later', startsAt: inFuture(10 * DAY) });
    const soon = await createEvent({ name: 'Soon', startsAt: inFuture(1 * DAY) });
    const soldOut = await createEvent({
      name: 'Sold Out',
      startsAt: inFuture(5 * DAY),
      totalSeats: 10,
      seatsAvailable: 0,
    });
    await createEvent({ name: 'Past', startsAt: new Date(Date.now() - HOUR) });
    await createEvent({ name: 'Deleted', deletedAt: new Date() });

    const res = await get('/api/events');

    expect(res.status).toBe(200);
    expect(res.body.data.items.map((e: { id: string }) => e.id)).toEqual([
      soon.id,
      soldOut.id,
      later.id,
    ]);
    const so = res.body.data.items.find((e: { id: string }) => e.id === soldOut.id);
    expect(so).toMatchObject({ seatsAvailable: 0, status: 'SOLD_OUT', isBookable: false });
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 12, total: 3, totalPages: 1 });
  });

  it('paginates', async () => {
    for (let i = 1; i <= 5; i++) await createEvent({ startsAt: inFuture(i * DAY) });
    const res = await get('/api/events?page=2&limit=2');
    expect(res.body.data.items).toHaveLength(2);
    expect(res.body.data.pagination).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });
  });

  it('returns an empty list cleanly', async () => {
    const res = await get('/api/events');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
    expect(res.body.data.pagination.total).toBe(0);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/events')).status).toBe(401);
  });

  it('rejects invalid pagination', async () => {
    expect((await get('/api/events?page=0')).status).toBe(400);
    expect((await get('/api/events?limit=500')).status).toBe(400);
  });
});

describe('GET /api/events/:id', () => {
  it('returns a single event', async () => {
    const e = await createEvent({ name: 'Detail' });
    const res = await get(`/api/events/${e.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.event).toMatchObject({ id: e.id, name: 'Detail' });
  });

  it('returns 404 for unknown, malformed or deleted events', async () => {
    const deleted = await createEvent({ deletedAt: new Date() });
    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid', deleted.id]) {
      const res = await get(`/api/events/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('EVENT_NOT_FOUND');
    }
  });
});

describe('GET /api/events/search', () => {
  beforeEach(async () => {
    await createEvent({
      name: 'Neon Nights Music Festival',
      venue: 'Mahalaxmi Lawns, Mumbai',
      category: 'FESTIVAL',
      ticketPrice: 250000,
      startsAt: new Date('2099-03-10T14:00:00Z'),
    });
    await createEvent({
      name: 'FutureTech AI Conference',
      venue: 'BIEC, Bengaluru',
      category: 'CONFERENCE',
      ticketPrice: 150000,
      startsAt: new Date('2099-03-12T04:00:00Z'),
    });
    await createEvent({
      name: 'Midnight Comedy Club',
      venue: 'Canvas Laugh Club, Mumbai',
      category: 'COMEDY',
      ticketPrice: 50000,
      startsAt: new Date('2099-03-15T15:30:00Z'),
    });
    await createEvent({
      name: 'Neon Jazz Evening',
      venue: 'NCPA, Mumbai',
      category: 'CONCERT',
      ticketPrice: 90000,
      startsAt: new Date('2099-04-01T13:30:00Z'),
    });
    await createEvent({
      name: 'Neon Past Show',
      venue: 'Old Hall',
      category: 'CONCERT',
      ticketPrice: 90000,
      startsAt: new Date(Date.now() - DAY),
    });
  });

  const names = (res: request.Response) => res.body.data.items.map((e: { name: string }) => e.name);

  it('matches names partially and case-insensitively, upcoming only', async () => {
    const res = await get('/api/events/search?name=nEoN');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Neon Nights Music Festival', 'Neon Jazz Evening']);
  });

  it('searches by venue case-insensitively', async () => {
    expect(names(await get('/api/events/search?venue=mumbai'))).toEqual([
      'Neon Nights Music Festival',
      'Midnight Comedy Club',
      'Neon Jazz Evening',
    ]);
  });

  it('filters by category', async () => {
    expect(names(await get('/api/events/search?category=CONFERENCE'))).toEqual([
      'FutureTech AI Conference',
    ]);
    expect(names(await get('/api/events/search?category=comedy'))).toEqual([
      'Midnight Comedy Club',
    ]);
  });

  it('keyword q matches name or venue', async () => {
    expect(names(await get('/api/events/search?q=bengaluru'))).toEqual([
      'FutureTech AI Conference',
    ]);
  });

  it('filters by an inclusive date-only range interpreted in IST', async () => {
    // 2099-03-12T04:00Z is 09:30 IST on 12 Mar; 2099-03-15T15:30Z is 21:00 IST on 15 Mar
    const res = await get('/api/events/search?startDate=2099-03-12&endDate=2099-03-15');
    expect(names(res)).toEqual(['FutureTech AI Conference', 'Midnight Comedy Club']);
  });

  it('accepts full ISO timestamps as exact boundaries', async () => {
    const res = await get(
      '/api/events/search?startDate=2099-03-12T04:00:00Z&endDate=2099-03-12T04:00:00Z',
    );
    expect(names(res)).toEqual(['FutureTech AI Conference']);
  });

  it('filters by price range in paise with inclusive boundaries', async () => {
    expect(names(await get('/api/events/search?minPrice=90000&maxPrice=150000'))).toEqual([
      'FutureTech AI Conference',
      'Neon Jazz Evening',
    ]);
    expect(names(await get('/api/events/search?maxPrice=50000'))).toEqual(['Midnight Comedy Club']);
  });

  it('combines filters with AND semantics', async () => {
    expect(
      names(
        await get('/api/events/search?name=neon&venue=mumbai&category=CONCERT&maxPrice=100000'),
      ),
    ).toEqual(['Neon Jazz Evening']);
  });

  it('sorts by a supported field deterministically', async () => {
    expect(names(await get('/api/events/search?sortBy=ticketPrice&sortOrder=desc'))).toEqual([
      'Neon Nights Music Festival',
      'FutureTech AI Conference',
      'Neon Jazz Evening',
      'Midnight Comedy Club',
    ]);
  });

  it('paginates search results', async () => {
    const res = await get('/api/events/search?venue=mumbai&limit=2&page=2');
    expect(names(res)).toEqual(['Neon Jazz Evening']);
    expect(res.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('returns empty results when nothing matches', async () => {
    const res = await get('/api/events/search?name=zzzz');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
  });

  it.each([
    ['inverted date range', 'startDate=2099-04-01&endDate=2099-03-01'],
    ['invalid date', 'startDate=yesterday'],
    ['inverted price range', 'minPrice=5000&maxPrice=100'],
    ['negative price', 'minPrice=-1'],
    ['unsupported sort field', 'sortBy=passwordHash'],
    ['unsupported category', 'category=KARAOKE'],
  ])('rejects %s with 400', async (_l, qs) => {
    const res = await get(`/api/events/search?${qs}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('is not shadowed by the /:id route', async () => {
    const res = await get('/api/events/search');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(4);
  });
});
