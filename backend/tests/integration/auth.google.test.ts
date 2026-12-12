import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer } from '../fixtures/mail.js';
import type { GoogleProfile } from '../../src/modules/auth/google.js';
import { AppError } from '../../src/errors/AppError.js';

// Stands in for Google's signature check: the "credential" names a profile below.
const profiles: Record<string, GoogleProfile> = {
  nisha: { sub: 'g-111', email: 'nisha@gmail.com', emailVerified: true, name: 'Nisha Iyer' },
  unverified: { sub: 'g-222', email: 'someone@gmail.com', emailVerified: false, name: 'Someone' },
  existing: { sub: 'g-333', email: 'dev@example.com', emailVerified: true, name: 'Dev Shah' },
};
const verifyGoogleToken = async (credential: string) => {
  const p = profiles[credential];
  if (!p) throw AppError.unauthorized('Google sign-in failed. Please try again.');
  return p;
};

const { mailer, outbox } = memoryMailer();
const app = buildTestApp({ mailer, verifyGoogleToken });
beforeEach(() => void outbox.splice(0));

describe('POST /api/auth/google', () => {
  it('creates an account on first sign-in, sets the session cookie and sends a welcome email', async () => {
    const res = await request(app).post('/api/auth/google').send({ credential: 'nisha' });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: 'nisha@gmail.com', name: 'Nisha Iyer', role: 'USER' });
    expect(String(res.headers['set-cookie'])).toMatch(/eventra_session=/);
    const user = await testDb.user.findUniqueOrThrow({ where: { email: 'nisha@gmail.com' } });
    expect(user).toMatchObject({ googleId: 'g-111', passwordHash: null });
    expect(outbox.map((m) => m.subject).join()).toMatch(/welcome/i);
  });

  it('signs the same person in again without creating a duplicate', async () => {
    await request(app).post('/api/auth/google').send({ credential: 'nisha' }).expect(200);
    await request(app).post('/api/auth/google').send({ credential: 'nisha' }).expect(200);
    expect(await testDb.user.count({ where: { email: 'nisha@gmail.com' } })).toBe(1);
    expect(outbox.at(-1)!.subject).toMatch(/sign-in/i);
  });

  it('links Google to an existing account with the same verified email', async () => {
    const { user } = await createUser({ email: 'dev@example.com' });
    const res = await request(app).post('/api/auth/google').send({ credential: 'existing' });
    expect(res.body.data.user.id).toBe(user.id);
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).googleId).toBe('g-333');
  });

  it('never grants admin, even when the Google email belongs to an admin account', async () => {
    await createUser({ email: 'dev@example.com', role: 'ADMIN' });
    const res = await request(app).post('/api/auth/google').send({ credential: 'existing' });
    expect(res.status).toBe(403);
  });

  it('rejects unverified Google emails and bad credentials', async () => {
    await request(app).post('/api/auth/google').send({ credential: 'unverified' }).expect(401);
    await request(app).post('/api/auth/google').send({ credential: 'forged' }).expect(401);
    expect(await testDb.user.count()).toBe(0);
  });

  it('returns 503 when Google sign-in is not configured', async () => {
    const off = buildTestApp({ mailer });
    const res = await request(off).post('/api/auth/google').send({ credential: 'nisha' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('a Google-only account cannot be logged into with an empty or guessed password', async () => {
    await request(app).post('/api/auth/google').send({ credential: 'nisha' }).expect(200);
    await request(app).post('/api/auth/login').send({ email: 'nisha@gmail.com', password: 'anything1' }).expect(401);
  });
});
