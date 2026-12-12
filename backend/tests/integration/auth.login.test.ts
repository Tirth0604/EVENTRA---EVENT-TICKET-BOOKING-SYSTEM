import request from 'supertest';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { buildTestApp, testEnv } from '../fixtures/app.js';
import { bearer, createUser, signToken } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';

const app = buildTestApp();

describe('POST /api/auth/login', () => {
  it('returns a signed JWT, the public user and an HttpOnly session cookie', async () => {
    const { user, password } = await createUser({ email: 'kiran@example.com' });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'KIRAN@example.com ', password });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      id: user.id,
      email: 'kiran@example.com',
      role: 'USER',
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    const payload = jwt.verify(res.body.data.token, testEnv.JWT_SECRET) as jwt.JwtPayload;
    expect(payload.sub).toBe(user.id);
    expect(payload.exp).toBeGreaterThan(payload.iat!);

    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/eventra_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('returns the same generic 401 for a wrong password and an unknown email', async () => {
    const { user } = await createUser();
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPass1' });
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@example.com', password: 'WrongPass1' });

    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('validates the login body', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'bad' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rate-limits repeated login attempts with 429', async () => {
    const limited = buildTestApp({ env: { AUTH_RATE_LIMIT_MAX: 3 } });
    const attempt = () =>
      request(limited)
        .post('/api/auth/login')
        .send({ email: 'x@example.com', password: 'Nope1234' });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});

describe('GET /api/auth/me (JWT authentication)', () => {
  it('returns the current user for a valid Bearer token', async () => {
    const { user, token } = await createUser();
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(user.id);
  });

  it('accepts the HttpOnly session cookie set by login', async () => {
    const { user, password } = await createUser();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: user.email, password }).expect(200);
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(user.id);
  });

  it.each([
    ['missing token', {}],
    ['malformed token', { Authorization: 'Bearer not.a.jwt' }],
    [
      'token signed with another secret',
      { Authorization: `Bearer ${jwt.sign({ role: 'USER' }, 'x'.repeat(40), { subject: 'abc' })}` },
    ],
  ])('rejects %s with 401 INVALID_TOKEN', async (_l, headers) => {
    const res = await request(app)
      .get('/api/auth/me')
      .set(headers as Record<string, string>);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects an expired token with 401', async () => {
    const { user } = await createUser();
    const expired = await signToken(user.id, 'USER', { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects a valid token whose account no longer exists', async () => {
    const { user, token } = await createUser();
    await testDb.user.delete({ where: { id: user.id } });
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(401);
  });

  it('logout clears the session cookie', async () => {
    const { user, password } = await createUser();
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: user.email, password }).expect(200);
    await agent.post('/api/auth/logout').set('X-Requested-With', 'eventra').expect(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
