import { createHash } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer, resetTokenFrom } from '../fixtures/mail.js';

const { mailer, outbox } = memoryMailer();
const app = buildTestApp({ mailer });
beforeEach(() => void outbox.splice(0));

const login = (email: string, password: string) => request(app).post('/api/auth/login').send({ email, password });

async function requestReset(email: string) {
  await request(app).post('/api/auth/forgot-password').send({ email }).expect(200);
  return resetTokenFrom(outbox.at(-1)!);
}

describe('POST /api/auth/forgot-password', () => {
  it('emails a reset link and stores only a hash of the token', async () => {
    const { user } = await createUser({ email: 'meera@example.com' });
    const res = await request(app).post('/api/auth/forgot-password').send({ email: 'MEERA@example.com' });

    expect(res.status).toBe(200);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe('meera@example.com');
    expect(outbox[0]!.text).toContain('http://localhost:5173/reset-password?token=');
    const token = resetTokenFrom(outbox[0]!);
    const row = await testDb.passwordResetToken.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
    expect(row.tokenHash).not.toContain(token);
  });

  it('answers the same way for unknown emails and sends nothing (no account enumeration)', async () => {
    await createUser({ email: 'known@example.com' });
    const known = await request(app).post('/api/auth/forgot-password').send({ email: 'known@example.com' });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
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

    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'N3wPassword!' });
    expect(res.status).toBe(200);
    await login(user.email, password).expect(401);
    await login(user.email, 'N3wPassword!').expect(200);
    expect(outbox.some((m) => m.to === user.email && /password (was )?changed/i.test(m.subject))).toBe(true);
  });

  it('is single-use', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'N3wPassword!' }).expect(200);
    const again = await request(app).post('/api/auth/reset-password').send({ token, password: 'An0therPass!' });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_RESET_TOKEN');
  });

  it('rejects expired and unknown tokens', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    await testDb.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await request(app).post('/api/auth/reset-password').send({ token, password: 'N3wPassword!' });
    const unknown = await request(app).post('/api/auth/reset-password').send({ token: 'x'.repeat(43), password: 'N3wPassword!' });
    for (const res of [expired, unknown]) {
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVALID_RESET_TOKEN');
    }
  });

  it('applies the password policy', async () => {
    const { user } = await createUser();
    const token = await requestReset(user.email);
    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('signs out sessions issued before the reset', async () => {
    const { user, password } = await createUser();
    const old = (await login(user.email, password)).body.data.token as string;
    await new Promise((r) => setTimeout(r, 1100)); // JWT iat has 1-second resolution
    const token = await requestReset(user.email);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'N3wPassword!' }).expect(200);
    await request(app).get('/api/auth/me').set(bearer(old)).expect(401);
  });
});

describe('POST /api/auth/change-password', () => {
  it('requires the current password', async () => {
    const { token } = await createUser();
    const res = await request(app).post('/api/auth/change-password').set(bearer(token)).send({ currentPassword: 'WrongPass1', newPassword: 'N3wPassword!' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('changes the password, emails a confirmation and returns a fresh session', async () => {
    const { user, password, token } = await createUser();
    const res = await request(app).post('/api/auth/change-password').set(bearer(token)).send({ currentPassword: password, newPassword: 'N3wPassword!' });
    expect(res.status).toBe(200);
    await request(app).get('/api/auth/me').set(bearer(res.body.data.token)).expect(200);
    await login(user.email, 'N3wPassword!').expect(200);
    expect(outbox.some((m) => /password (was )?changed/i.test(m.subject))).toBe(true);
  });

  it('requires authentication', async () => {
    await request(app).post('/api/auth/change-password').send({ currentPassword: 'a', newPassword: 'N3wPassword!' }).expect(401);
  });
});
