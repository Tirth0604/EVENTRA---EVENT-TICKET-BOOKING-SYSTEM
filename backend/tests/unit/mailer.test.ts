import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMailer } from '../../src/modules/mail/mailer.js';
import { logger } from '../../src/utils/logger.js';
import { testEnv } from '../fixtures/app.js';

const msg = {
  to: 'a@example.com',
  subject: 'Reset',
  text: 'https://x/reset-password?token=SECRET',
  html: '<a>SECRET</a>',
};
afterEach(() => vi.restoreAllMocks());

describe('mailer without SMTP', () => {
  it('logs delivery metadata only, never the body or links', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => undefined as never);
    await createMailer({ ...testEnv, NODE_ENV: 'test' }).send(msg);
    expect(JSON.stringify(info.mock.calls)).not.toContain('SECRET');
    expect(JSON.stringify(info.mock.calls)).toContain('a@example.com');
  });
});

describe('mailer with a Brevo API key', () => {
  const env = { ...testEnv, BREVO_API_KEY: 'test-brevo-key', MAIL_FROM: 'Eventra <tickets@example.com>' };

  it('sends through the Brevo transactional email API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"messageId":"m1"}', { status: 201 }));
    await createMailer(env).send(msg);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init!.headers as Record<string, string>)['api-key']).toBe('test-brevo-key');
    expect(JSON.parse(String(init!.body))).toEqual({
      sender: { name: 'Eventra', email: 'tickets@example.com' },
      to: [{ email: 'a@example.com' }],
      subject: 'Reset',
      textContent: msg.text,
      htmlContent: msg.html,
    });
  });

  it('throws on a rejected send so the outbox retries, without leaking the key', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"code":"unauthorized","message":"Key not found"}', { status: 401 }));
    const err = await createMailer(env).send(msg).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/401/);
    expect((err as Error).message).not.toContain('test-brevo-key');
  });
});
