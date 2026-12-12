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
const names = (res: request.Response) =>
  res.body.data.items.map((e: { name: string }) => e.name).sort();

describe('location and availability filters', () => {
  beforeEach(async () => {
    await createEvent({
      name: 'Mumbai Gig',
      venue: 'NSCI Dome, Mumbai',
      startsAt: inFuture(1 * DAY),
    });
    await createEvent({
      name: 'Mumbai Sold Out',
      venue: 'Wankhede Stadium',
      city: 'Mumbai',
      startsAt: inFuture(2 * DAY),
      totalSeats: 10,
      seatsAvailable: 0,
    });
    await createEvent({
      name: 'Delhi Jazz',
      venue: 'Piano Man, Delhi',
      city: 'Delhi',
      startsAt: inFuture(3 * DAY),
    });
    // "Navi Mumbai" must not match the city "Mumbai".
    await createEvent({
      name: 'Navi Show',
      venue: 'CIDCO Hall, Navi Mumbai',
      city: 'Navi Mumbai',
      startsAt: inFuture(4 * DAY),
    });
  });

  it("filters by the event's city field (not by parsing the venue), case-insensitively", async () => {
    const res = await get('/api/events/search?city=MUMBAI');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Mumbai Gig', 'Mumbai Sold Out']);
  });

  it('can hide sold-out events', async () => {
    const res = await get('/api/events/search?city=Mumbai&available=true');
    expect(names(res)).toEqual(['Mumbai Gig']);
  });

  it('rejects an invalid availability flag', async () => {
    const res = await get('/api/events/search?available=maybe');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/events/cities', () => {
  it('lists cities with upcoming events and how many, busiest first', async () => {
    await createEvent({ venue: 'A', city: 'Mumbai', startsAt: inFuture(DAY) });
    await createEvent({ venue: 'B, somewhere', city: 'Mumbai', startsAt: inFuture(DAY) });
    await createEvent({ venue: 'C', city: 'Pune', startsAt: inFuture(DAY) });
    await createEvent({ venue: 'D', city: 'Goa', startsAt: new Date(Date.now() - HOUR) }); // past
    await createEvent({
      venue: 'E',
      city: 'Delhi',
      startsAt: inFuture(DAY),
      deletedAt: new Date(),
    }); // deleted

    const res = await get('/api/events/cities');
    expect(res.status).toBe(200);
    expect(res.body.data.cities).toEqual([
      { city: 'Mumbai', count: 2 },
      { city: 'Pune', count: 1 },
    ]);
  });

  it('requires authentication', async () => {
    await request(app).get('/api/events/cities').expect(401);
  });
});
