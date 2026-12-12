import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPrisma } from '../../src/database/prisma.js';
import { buildTestApp, testEnv } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { DAY, createEvent } from '../fixtures/events.js';

const app = buildTestApp();

describe('centralised error handling', () => {
  it('maps malformed JSON to 400 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects oversized bodies with 413', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
  });

  it('hides internals on unexpected failures and reports readiness failure as 503', async () => {
    const broken = createApp({
      db: createPrisma('postgresql://nobody@127.0.0.1:1/none'),
      env: testEnv,
    });
    const ready = await request(broken).get('/api/ready');
    expect(ready.status).toBe(503);
    expect(ready.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const { token } = await createUser();
    const res = await request(broken).get('/api/events').set(bearer(token));
    expect([401, 500]).toContain(res.status); // auth lookup fails closed
    expect(JSON.stringify(res.body)).not.toMatch(/postgresql|stack|prisma/i);
  });

  it('sets secure headers and a request id', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toEqual(expect.any(String));
  });
});

describe('admin event list filters', () => {
  it('filters by status and category and sorts', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    await createEvent({
      name: 'Old Concert',
      category: 'CONCERT',
      startsAt: new Date(Date.now() - DAY),
    });
    await createEvent({ name: 'New Concert', category: 'CONCERT' });
    await createEvent({ name: 'New Talk', category: 'CONFERENCE' });
    const names = async (qs: string) =>
      (
        await request(app).get(`/api/admin/events?${qs}`).set(bearer(admin.token))
      ).body.data.items.map((e: { name: string }) => e.name);
    expect(await names('status=past')).toEqual(['Old Concert']);
    expect(await names('status=upcoming&category=concert')).toEqual(['New Concert']);
    expect(await names('sortBy=name&sortOrder=asc')).toEqual([
      'New Concert',
      'New Talk',
      'Old Concert',
    ]);
  });
});
