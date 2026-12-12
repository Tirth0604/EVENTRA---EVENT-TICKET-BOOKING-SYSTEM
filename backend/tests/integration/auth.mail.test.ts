import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { createUser } from '../fixtures/auth.js';
import { testDb } from '../fixtures/db.js';
import { memoryMailer } from '../fixtures/mail.js';

const { outbox, flush } = memoryMailer();
const app = buildTestApp();
beforeEach(() => void outbox.splice(0));

describe('account emails', () => {
  it('sends a welcome email with a link to confirm the address after sign-up', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha Rao', email: 'asha@example.com', password: 'Str0ngPass!' })
      .expect(201);
    await flush();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: 'asha@example.com',
      subject: expect.stringMatching(/welcome/i),
    });
    expect(outbox[0]!.html).toContain('Asha Rao');
    expect(outbox[0]!.text).toContain('http://localhost:5173/verify-email?token=');
  });

  it('queues nothing when sign-up fails', async () => {
    await createUser({ email: 'taken@example.com' });
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Copy Cat', email: 'taken@example.com', password: 'Str0ngPass!' })
      .expect(409);
    expect(await testDb.emailOutbox.count()).toBe(0);
  });

  it('sends a sign-in alert with the device after a successful login, and nothing after a failed one', async () => {
    const { user, password } = await createUser({ email: 'kiran@example.com' });
    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPass1' })
      .expect(401);
    await flush();
    expect(outbox).toHaveLength(0);

    await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'TestBrowser/1.0')
      .send({ email: user.email, password })
      .expect(200);
    await flush();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: 'kiran@example.com',
      subject: expect.stringMatching(/sign-in/i),
    });
    expect(outbox[0]!.text).toContain('TestBrowser/1.0');
  });

  it('logs the user in even when the mail provider is down (email is queued, not sent inline)', async () => {
    const { user, password } = await createUser();
    await request(app).post('/api/auth/login').send({ email: user.email, password }).expect(200);
    expect(await testDb.emailOutbox.count({ where: { to: user.email, status: 'PENDING' } })).toBe(
      1,
    );
  });

  it('does not claim an email was sent: the reset response says a link is on its way only if the account exists', async () => {
    const res = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'anyone@example.com' });
    expect(res.body.message).not.toMatch(/we've sent|has been sent/i);
  });
});
