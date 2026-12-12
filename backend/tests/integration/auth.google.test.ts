import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer, verifyTokenFrom } from '../fixtures/mail.js';
import type { GoogleProfile } from '../../src/modules/auth/google.js';
import { AppError } from '../../src/errors/AppError.js';

// Stands in for Google's signature check (covered against the real library in unit/googleVerifier).
// The "credential" names a profile below.
const profiles: Record<string, GoogleProfile> = {
  nisha: { sub: 'g-111', email: 'nisha@gmail.com', emailVerified: true, name: 'Nisha Iyer' },
  unverified: { sub: 'g-222', email: 'someone@gmail.com', emailVerified: false, name: 'Someone' },
  // A Gmail address: Google is authoritative for it.
  gmailDev: { sub: 'g-333', email: 'dev@gmail.com', emailVerified: true, name: 'Dev Shah' },
  // A Workspace account (hd claim): Google is authoritative for the domain.
  workspace: {
    sub: 'g-444',
    email: 'ops@acme.in',
    emailVerified: true,
    name: 'Ops',
    hostedDomain: 'acme.in',
  },
  // A Google account on a non-Google address: email_verified alone doesn't prove current ownership.
  outsider: { sub: 'g-555', email: 'dev@example.com', emailVerified: true, name: 'Not Proven' },
  otherGmail: { sub: 'g-666', email: 'second@gmail.com', emailVerified: true, name: 'Second' },
};
const verifyGoogleToken = async (credential: string) => {
  const p = profiles[credential];
  if (!p) throw AppError.unauthorized('Google sign-in failed. Please try again.');
  return p;
};

const { outbox, flush } = memoryMailer();
const app = buildTestApp({ verifyGoogleToken });
beforeEach(() => void outbox.splice(0));
const google = (credential: string) => request(app).post('/api/auth/google').send({ credential });
const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });

describe('POST /api/auth/google: sign-in and sign-up', () => {
  it('first sign-in creates a verified account, sets the session cookie and sends a welcome email', async () => {
    const res = await google('nisha');
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      email: 'nisha@gmail.com',
      role: 'USER',
      emailVerified: true,
      hasPassword: false,
      googleLinked: true,
    });
    expect(String(res.headers['set-cookie'])).toMatch(/eventra_session=/);
    expect(
      await testDb.user.findUniqueOrThrow({ where: { email: 'nisha@gmail.com' } }),
    ).toMatchObject({ googleId: 'g-111', passwordHash: null });
    await flush();
    expect(outbox.map((m) => m.subject).join()).toMatch(/welcome/i);
  });

  it('returning users are signed in again without a duplicate account', async () => {
    await google('nisha').expect(200);
    await google('nisha').expect(200);
    expect(await testDb.user.count({ where: { email: 'nisha@gmail.com' } })).toBe(1);
    await flush();
    expect(outbox.at(-1)!.subject).toMatch(/sign-in/i);
  });

  it('a new account on a non-Google address starts unverified and gets a verification link', async () => {
    const res = await google('outsider');
    expect(res.body.data.user.emailVerified).toBe(false);
    await flush();
    expect(() => verifyTokenFrom(outbox.at(-1)!)).not.toThrow();
  });

  it('rejects unverified Google emails and bad or expired credentials, creating nothing', async () => {
    await google('unverified').expect(401);
    await google('forged-or-expired').expect(401);
    expect(await testDb.user.count()).toBe(0);
  });

  it('returns 503 when Google sign-in is not configured', async () => {
    const res = await request(buildTestApp())
      .post('/api/auth/google')
      .send({ credential: 'nisha' });
    expect(res.status).toBe(503);
  });

  it('a Google-only account cannot be logged into with a guessed password', async () => {
    await google('nisha').expect(200);
    await login('nisha@gmail.com', 'anything1').expect(401);
  });
});

describe('POST /api/auth/google: linking to an existing account by email', () => {
  it('links to a verified account when Google is authoritative for the address, and tells the owner', async () => {
    const { user } = await createUser({ email: 'dev@gmail.com' });
    const res = await google('gmailDev');
    expect(res.status).toBe(200);
    expect(res.body.data.user.id).toBe(user.id);
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).googleId).toBe(
      'g-333',
    );
    await flush();
    expect(outbox.some((m) => /google/i.test(m.subject) && m.to === 'dev@gmail.com')).toBe(true);
  });

  it('Workspace (hd) addresses count as authoritative', async () => {
    const { user } = await createUser({ email: 'ops@acme.in' });
    expect((await google('workspace')).body.data.user.id).toBe(user.id);
  });

  it('refuses to auto-link when Google is not authoritative for the address', async () => {
    const { user } = await createUser({ email: 'dev@example.com' });
    const res = await google('outsider');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('GOOGLE_LINK_REQUIRED');
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).googleId).toBeNull();
  });

  it('an unverified local account (possibly registered by someone else) is taken over: its password and sessions are revoked', async () => {
    // A squatter registered the Gmail address first and never proved they own it.
    const squatter = await createUser({
      email: 'dev@gmail.com',
      password: 'Squatt3rPass!',
      verified: false,
    });
    const res = await google('gmailDev');
    expect(res.status).toBe(200);

    await login('dev@gmail.com', 'Squatt3rPass!').expect(401);
    await request(app).get('/api/auth/me').set(bearer(squatter.token)).expect(401);
    const owner = await testDb.user.findUniqueOrThrow({ where: { email: 'dev@gmail.com' } });
    expect(owner).toMatchObject({ googleId: 'g-333', passwordHash: null });
    expect(owner.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('never grants admin, even when the Google email belongs to an admin account', async () => {
    await createUser({ email: 'dev@gmail.com', role: 'ADMIN' });
    expect((await google('gmailDev')).status).toBe(403);
  });

  it('does not replace a different Google account already linked to that email', async () => {
    await testDb.user.create({
      data: { name: 'Dev', email: 'dev@gmail.com', googleId: 'g-old', emailVerifiedAt: new Date() },
    });
    const res = await google('gmailDev');
    expect(res.status).toBe(409);
    expect(
      (await testDb.user.findUniqueOrThrow({ where: { email: 'dev@gmail.com' } })).googleId,
    ).toBe('g-old');
  });
});

describe('POST /api/auth/google/link (signed in)', () => {
  it('connects a Google account to the signed-in user', async () => {
    const { user, token } = await createUser({ email: 'dev@example.com' });
    const res = await request(app)
      .post('/api/auth/google/link')
      .set(bearer(token))
      .send({ credential: 'outsider' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.googleLinked).toBe(true);
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).googleId).toBe(
      'g-555',
    );
    expect((await google('outsider')).body.data.user.id).toBe(user.id);
  });

  it('refuses a Google account that already belongs to someone else', async () => {
    await google('otherGmail').expect(200);
    const { token } = await createUser();
    const res = await request(app)
      .post('/api/auth/google/link')
      .set(bearer(token))
      .send({ credential: 'otherGmail' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('GOOGLE_ACCOUNT_IN_USE');
  });

  it('requires authentication', async () => {
    await request(app).post('/api/auth/google/link').send({ credential: 'nisha' }).expect(401);
  });
});
