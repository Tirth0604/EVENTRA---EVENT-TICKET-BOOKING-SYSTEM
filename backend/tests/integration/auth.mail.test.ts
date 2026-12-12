import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../fixtures/app.js';
import { createUser } from '../fixtures/auth.js';
import { memoryMailer } from '../fixtures/mail.js';

const { mailer, outbox } = memoryMailer();
const app = buildTestApp({ mailer });
beforeEach(() => void outbox.splice(0));

describe('account emails', () => {
  it('sends a welcome email after sign-up', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Asha Rao', email: 'asha@example.com', password: 'Str0ngPass!' }).expect(201);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ to: 'asha@example.com', subject: expect.stringMatching(/welcome/i) });
    expect(outbox[0]!.html).toContain('Asha Rao');
  });

  it('sends a sign-in alert with the device after a successful login, and nothing after a failed one', async () => {
    const { user, password } = await createUser({ email: 'kiran@example.com' });
    await request(app).post('/api/auth/login').send({ email: user.email, password: 'WrongPass1' }).expect(401);
    expect(outbox).toHaveLength(0);

    await request(app).post('/api/auth/login').set('User-Agent', 'TestBrowser/1.0').send({ email: user.email, password }).expect(200);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ to: 'kiran@example.com', subject: expect.stringMatching(/sign-in/i) });
    expect(outbox[0]!.text).toContain('TestBrowser/1.0');
  });

  it('still logs the user in when the mail server fails', async () => {
    const broken = buildTestApp({ mailer: { send: async () => { throw new Error('SMTP down'); } } });
    const { user, password } = await createUser();
    await request(broken).post('/api/auth/login').send({ email: user.email, password }).expect(200);
  });
});
