import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { testDb } from '../fixtures/db.js';

// Production runs several API instances; an in-memory counter per instance would multiply the limit.
describe('auth rate limit is shared through the database', () => {
  const login = (app: ReturnType<typeof buildTestApp>) =>
    request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'Nope1234' });

  it('counts attempts across separate API instances', async () => {
    const a = buildTestApp({ env: { AUTH_RATE_LIMIT_MAX: 3 } });
    const b = buildTestApp({ env: { AUTH_RATE_LIMIT_MAX: 3 } });
    expect((await login(a)).status).toBe(401);
    expect((await login(b)).status).toBe(401);
    expect((await login(a)).status).toBe(401);
    const blocked = await login(b);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('starts a fresh window once the old one has expired', async () => {
    const app = buildTestApp({ env: { AUTH_RATE_LIMIT_MAX: 1 } });
    expect((await login(app)).status).toBe(401);
    expect((await login(app)).status).toBe(429);
    await testDb.$executeRaw`UPDATE rate_limits SET reset_at = now() - interval '1 second'`;
    expect((await login(app)).status).toBe(401);
  });
});
