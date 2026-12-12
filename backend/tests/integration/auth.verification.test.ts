import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { bearer, createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer, resetTokenFrom, verifyTokenFrom } from '../fixtures/mail.js';

const { outbox, flush } = memoryMailer();
const app = buildTestApp();
beforeEach(() => void outbox.splice(0));

async function register(email = 'tara@example.com') {
  await request(app)
    .post('/api/auth/register')
    .send({ name: 'Tara Sen', email, password: 'Str0ngPass!' })
    .expect(201);
  await flush();
  return verifyTokenFrom(outbox.at(-1)!);
}

describe('email verification', () => {
  it('new local accounts start unverified', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Tara Sen', email: 'tara@example.com', password: 'Str0ngPass!' });
    expect(res.body.data.user).toMatchObject({
      emailVerified: false,
      hasPassword: true,
      googleLinked: false,
    });
  });

  it('the emailed link verifies the address, once', async () => {
    const token = await register();
    const res = await request(app).post('/api/auth/verify-email').send({ token });
    expect(res.status).toBe(200);
    expect(
      (await testDb.user.findUniqueOrThrow({ where: { email: 'tara@example.com' } }))
        .emailVerifiedAt,
    ).toBeInstanceOf(Date);

    const again = await request(app).post('/api/auth/verify-email').send({ token });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('INVALID_VERIFICATION_TOKEN');
  });

  it('rejects expired links and reset links used as verification links', async () => {
    const token = await register();
    await testDb.authToken.updateMany({
      where: { purpose: 'EMAIL_VERIFICATION' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await request(app).post('/api/auth/verify-email').send({ token }).expect(400);

    await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'tara@example.com' })
      .expect(200);
    await flush();
    const resetToken = resetTokenFrom(outbox.at(-1)!);
    await request(app).post('/api/auth/verify-email').send({ token: resetToken }).expect(400);
  });

  it('a signed-in unverified user can ask for a new link; verified users get nothing new', async () => {
    const unverified = await createUser({ verified: false });
    await request(app)
      .post('/api/auth/resend-verification')
      .set(bearer(unverified.token))
      .expect(200);
    const verified = await createUser();
    await request(app)
      .post('/api/auth/resend-verification')
      .set(bearer(verified.token))
      .expect(200);
    await flush();
    expect(outbox.map((m) => m.to)).toEqual([unverified.user.email]);
    await request(app)
      .post('/api/auth/verify-email')
      .send({ token: verifyTokenFrom(outbox[0]!) })
      .expect(200);
  });

  it('completing a password reset also proves the address', async () => {
    const { user } = await createUser({ verified: false });
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    await flush();
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: resetTokenFrom(outbox.at(-1)!), password: 'N3wPassword!' })
      .expect(200);
    expect(
      (await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt,
    ).toBeInstanceOf(Date);
  });
});
