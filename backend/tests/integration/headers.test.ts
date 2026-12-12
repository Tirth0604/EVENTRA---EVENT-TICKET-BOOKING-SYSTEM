import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';

const app = buildTestApp();

describe('API caching headers', () => {
  it('marks authenticated responses as not storable by any cache', async () => {
    const { token } = await createUser();
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('applies to errors and public reads too, so nothing user-specific is ever cached by mistake', async () => {
    expect((await request(app).get('/api/auth/me')).headers['cache-control']).toBe('no-store');
    expect((await request(app).get('/api/events')).headers['cache-control']).toBe('no-store');
  });
});
