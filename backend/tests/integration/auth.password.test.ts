import { createHash } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer, resetTokenFrom } from '../fixtures/mail.js';

const { outbox, flush } = memoryMailer();
const app = buildTestApp();
beforeEach(() => void outbox.splice(0));

const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });

async function requestReset(email: string) {
  await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
  await flush();
  return resetTokenFrom(outbox.at(-1)!);
}

describe('POST /api/auth/forgot-password', () => {
  it('emails a reset link and stores only a hash of the token', async () => {
    const { user } = await createUser({ email: 'meera@example.com' });
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'MEERA@example.com' });
    await flush();

    expect(res.status).toBe(200);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe('meera@example.com');
    expect(outbox[0]!.text).toContain('http://localhost:5173/reset-password?token=');
    const token = resetTokenFrom(outbox[0]!);
    const row = await testDb.authToken.findFirstOrThrow({
      where: { userId: user.id, purpose: 'PASSWORD_RESET' },
    });
    expect(row.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(row.tokenHash).not.toContain(token);
  });

  it('answers the same way for unknown emails and sends nothing (no account enumeration)', async () => {
    await createUser({ email: 'known@example.com' });
    const known = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'known@example.com' });
    const unknown = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'ghost@example.com' });
    await flush();
    expect(unknown.status).toBe(200);
    expect(unknown.body.message).toBe(known.body.message);
    expect(outbox.map((m) => m.to)).toEqual(['known@example.com']);
  });

  it('validates the email', async () => {
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'nope' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/reset-password', () => {
  it('sets the new password, confirms by email, and the old password stops working', async () => {
    const { user, password } = await createUser({ email: 'ravi@example.com' });
    const token = await requestReset(user.email);

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' });
    expect(res.status).toBe(200);
    await login(user.email, password).expect(401);
    await login(user.email, 'N3wPassword!').expect(200);
    await flush();
    expect(
      outbox.some((m) => m.to === user.email && /password (was )?changed/i.test(m.subject)),
    ).toBe(true);
  });

  it('is single-use', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' })
      .expect(200);
    const again = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'An0therPass!' });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_RESET_TOKEN');
  });

  it('rejects expired and unknown tokens', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    await testDb.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' });
    const unknown = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: 'x'.repeat(43), password: 'N3wPassword!' });
    for (const res of [expired, unknown]) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_RESET_TOKEN');
    }
  });

  it('applies the password policy', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('signs out sessions issued before the reset', async () => {
    const { user, password } = await createUser();
    const old = (await login(user.email, password)).body.data.token as string;
    const token = await requestReset(user.email);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' })
      .expect(200);
    await request(app).get('/api/auth/me').set(bearer(old)).expect(401);
  });
});

describe('POST /api/auth/change-password', () => {
  it('requires the current password', async () => {
    const { token } = await createUser();
    const res = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: 'WrongPass1', newPassword: 'N3wPassword!' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('changes the password, emails a confirmation and returns a fresh session', async () => {
    const { user, password, token } = await createUser();
    const res = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: password, newPassword: 'N3wPassword!' });
    expect(res.status).toBe(200);
    await request(app).get('/api/auth/me').set(bearer(res.body.data.token)).expect(200);
    await login(user.email, 'N3wPassword!').expect(200);
    await flush();
    expect(outbox.some((m) => /password (was )?changed/i.test(m.subject))).toBe(true);
  });

  it('requires authentication', async () => {
    await request(app)
      .post('/api/auth/change-password')
      .send({ currentPassword: 'a', newPassword: 'N3wPassword!' })
      .expect(401);
  });
});

describe('password changes end every other session and outstanding reset link', () => {
  it('revokes a session issued in the same second as the change (no artificial delay)', async () => {
    const { user, password } = await createUser();
    const a = (await login(user.email, password)).body.data.token as string;
    const b = (await login(user.email, password)).body.data.token as string;
    const res = await request(app)
      .post('/api/auth/change-password')
      .set(bearer(a))
      .send({ currentPassword: password, newPassword: 'N3wPassword!' });
    expect(res.status).toBe(200);
    await request(app).get('/api/auth/me').set(bearer(a)).expect(401);
    await request(app).get('/api/auth/me').set(bearer(b)).expect(401);
    await request(app).get('/api/auth/me').set(bearer(res.body.data.token)).expect(200);
  });

  it('a reset link requested before a normal password change no longer works', async () => {
    const { user, password, token } = await createUser();
    const resetToken = await requestReset(user.email);
    await request(app)
      .post('/api/auth/change-password')
      .set(bearer(token))
      .send({ currentPassword: password, newPassword: 'N3wPassword!' })
      .expect(200);

    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetToken, password: 'Hijack3dPass!' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_RESET_TOKEN');
    await login(user.email, 'N3wPassword!').expect(200);
  });

  it('a reset invalidates every other outstanding reset link', async () => {
    const { user } = await createUser();
    const first = await requestReset(user.email);
    const second = await requestReset(user.email);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: second, password: 'N3wPassword!' })
      .expect(200);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: first, password: 'Other0nePass!' })
      .expect(400);
  });

  it('two concurrent resets with the same link: exactly one succeeds', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    const passwords = ['Concurr3nt-A!', 'Concurr3nt-B!'];
    const results = await Promise.all(
      passwords.map((password) =>
        request(app).post('/api/auth/reset-password').send({ token, password }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    await login(user.email, passwords[results.findIndex((r) => r.status === 200)]!).expect(200);
  });

  it('rolls everything back when the database fails mid-reset: link still works, password unchanged', async () => {
    const { user, password } = await createUser();
    const token = await requestReset(user.email);
    // A client whose transactions fail at the password write, after the token was claimed.
    const failing = new Proxy(testDb, {
      get(target, prop, receiver) {
        if (prop !== '$transaction') return Reflect.get(target, prop, receiver);
        return (fn: (tx: unknown) => Promise<unknown>) =>
          target.$transaction((tx) =>
            fn(
              new Proxy(tx, {
                get(t, p, r) {
                  if (p !== 'user') return Reflect.get(t, p, r);
                  return new Proxy(t.user, {
                    get: (u, m, ur) =>
                      m === 'update'
                        ? () => Promise.reject(new Error('connection lost'))
                        : Reflect.get(u, m, ur),
                  });
                },
              }),
            ),
          );
      },
    });
    const broken = buildTestApp({ db: failing });
    await request(broken)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' })
      .expect(500);

    await login(user.email, password).expect(200);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token, password: 'N3wPassword!' })
      .expect(200);
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the session on the server, so the same bearer token stops working', async () => {
    const { user, password } = await createUser();
    const token = (await login(user.email, password)).body.data.token as string;
    await request(app).post('/api/auth/logout').set(bearer(token)).expect(200);
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(401);
  });

  it('only ends the session it was called with', async () => {
    const { user, password } = await createUser();
    const phone = (await login(user.email, password)).body.data.token as string;
    const laptop = (await login(user.email, password)).body.data.token as string;
    await request(app).post('/api/auth/logout').set(bearer(phone)).expect(200);
    await request(app).get('/api/auth/me').set(bearer(laptop)).expect(200);
  });

  it('works through the session cookie too', async () => {
    const { user, password } = await createUser();
    const token = (await login(user.email, password)).body.data.token as string;
    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `eventra_session=${token}`)
      .set('X-Requested-With', 'eventra')
      .expect(200);
    await request(app).get('/api/auth/me').set(bearer(token)).expect(401);
  });

  it('rejects a correctly signed token that has no server-side session', async () => {
    const { user } = await createUser();
    const jwt = await import('jsonwebtoken');
    const orphan = jwt.default.sign(
      { role: 'USER' },
      'test-secret-that-is-definitely-longer-than-32-chars',
      { subject: user.id, expiresIn: '1h' },
    );
    await request(app).get('/api/auth/me').set(bearer(orphan)).expect(401);
  });
});
