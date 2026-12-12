import { describe, expect, it } from 'vitest';
import { testDb } from '../fixtures/db.js';
import type { MailMessage, Mailer } from '../../src/modules/mail/mailer.js';
import { createMailWorker, enqueueEmail } from '../../src/modules/mail/outbox.js';

const msg = (to: string): MailMessage => ({
  to,
  subject: 'Hello',
  text: 'secret link https://x/reset-password?token=abc',
  html: '<p>hi</p>',
});

describe('email outbox worker', () => {
  it('sends queued email, records delivery, and clears the stored body', async () => {
    const sent: MailMessage[] = [];
    await enqueueEmail(testDb, 'test', msg('a@example.com'));
    const worker = createMailWorker(testDb, { send: async (m) => void sent.push(m) });
    await worker.drain();

    expect(sent.map((m) => m.to)).toEqual(['a@example.com']);
    const row = await testDb.emailOutbox.findFirstOrThrow();
    expect(row).toMatchObject({ status: 'SENT', attempts: 1, text: null, html: null });
    expect(row.sentAt).toBeInstanceOf(Date);
  });

  it('retries a temporary provider failure later instead of losing the email', async () => {
    await enqueueEmail(testDb, 'test', msg('b@example.com'));
    const down: Mailer = {
      send: async () => {
        throw new Error('421 try again later');
      },
    };
    await createMailWorker(testDb, down).drain();

    const row = await testDb.emailOutbox.findFirstOrThrow();
    expect(row).toMatchObject({ status: 'PENDING', attempts: 1, lastError: '421 try again later' });
    expect(row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(row.text).not.toBeNull(); // kept for the retry

    await testDb.emailOutbox.updateMany({ data: { nextAttemptAt: new Date(Date.now() - 1000) } });
    const sent: string[] = [];
    await createMailWorker(testDb, { send: async (m) => void sent.push(m.to) }).drain();
    expect(sent).toEqual(['b@example.com']);
  });

  it('gives up after the maximum attempts, marks the email FAILED and clears the body', async () => {
    await enqueueEmail(testDb, 'test', msg('c@example.com'));
    const down: Mailer = {
      send: async () => {
        throw new Error('550 mailbox unavailable');
      },
    };
    const worker = createMailWorker(testDb, down, { maxAttempts: 2 });
    await worker.drain();
    await testDb.emailOutbox.updateMany({ data: { nextAttemptAt: new Date(Date.now() - 1000) } });
    await worker.drain();

    const row = await testDb.emailOutbox.findFirstOrThrow();
    expect(row).toMatchObject({ status: 'FAILED', attempts: 2, text: null, html: null });
  });

  it('two workers running at once never send the same email twice', async () => {
    for (let i = 0; i < 10; i++) await enqueueEmail(testDb, 'test', msg(`user${i}@example.com`));
    const sent: string[] = [];
    const slow: Mailer = {
      send: async (m) => {
        await new Promise((r) => setTimeout(r, 5));
        sent.push(m.to);
      },
    };
    await Promise.all([
      createMailWorker(testDb, slow).drain(),
      createMailWorker(testDb, slow).drain(),
    ]);
    expect(sent.sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `user${i}@example.com`).sort(),
    );
  });

  it('reports queue health for monitoring', async () => {
    await enqueueEmail(testDb, 'test', msg('d@example.com'));
    const worker = createMailWorker(testDb, { send: async () => {} });
    expect(await worker.stats()).toMatchObject({ pending: 1, failed: 0 });
  });
});
