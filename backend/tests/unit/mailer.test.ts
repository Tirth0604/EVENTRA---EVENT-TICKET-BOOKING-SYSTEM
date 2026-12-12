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
