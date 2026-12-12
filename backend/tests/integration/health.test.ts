import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';

describe('health endpoints', () => {
  const app = buildTestApp();

  it('GET /api/health reports liveness', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok' } });
  });

  it('GET /api/ready checks the database', async () => {
    const res = await request(app).get('/api/ready');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      status: 'ready',
      database: 'up',
      email: { pending: 0, failed: 0 },
    });
  });

  it('unknown routes return a consistent 404 error', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: expect.any(String) },
    });
  });
});

describe('API documentation', () => {
  const app = buildTestApp();
  it('serves the OpenAPI document listing every mandatory endpoint', async () => {
    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(200);
    for (const p of [
      '/auth/register',
      '/auth/login',
      '/events',
      '/events/search',
      '/events/{id}',
      '/events/{id}/book',
      '/events/{id}/add-seats',
      '/bookings/me',
      '/bookings/{id}/cancel',
    ]) {
      expect(res.body.paths).toHaveProperty([p]);
    }
  });
});
