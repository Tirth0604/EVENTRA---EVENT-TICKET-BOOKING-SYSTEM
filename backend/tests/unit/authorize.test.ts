import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authenticate, requireRole } from '../../src/middleware/auth.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { testEnv } from '../fixtures/app.js';
import { testDb } from '../fixtures/db.js';
import { bearer, createUser } from '../fixtures/auth.js';

function appWithAdminRoute() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.post('/admin-only', authenticate(testDb, testEnv), requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('role authorization middleware', () => {
  const app = appWithAdminRoute();

  it('allows ADMIN', async () => {
    const { token } = await createUser({ role: 'ADMIN' });
    await request(app).post('/admin-only').set(bearer(token)).expect(200);
  });

  it('returns 403 FORBIDDEN for an authenticated USER', async () => {
    const { token } = await createUser();
    const res = await request(app).post('/admin-only').set(bearer(token));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 401 when unauthenticated', async () => {
    await request(app).post('/admin-only').expect(401);
  });

  it('uses the database role, not a forged token claim', async () => {
    const { user } = await createUser();
    const { signToken } = await import('../fixtures/auth.js');
    const forged = await signToken(user.id, 'ADMIN'); // claim says ADMIN, DB says USER
    await request(app).post('/admin-only').set(bearer(forged)).expect(403);
  });

  it('requires the CSRF header for cookie-authenticated state changes', async () => {
    const { token } = await createUser({ role: 'ADMIN' });
    const res = await request(app).post('/admin-only').set('Cookie', `eventra_session=${token}`);
    expect(res.status).toBe(403);
    await request(app)
      .post('/admin-only')
      .set('Cookie', `eventra_session=${token}`)
      .set('X-Requested-With', 'eventra')
      .expect(200);
  });
});
