import type { MailMessage, Mailer } from '../../src/modules/mail/mailer.js';
import { createMailWorker } from '../../src/modules/mail/outbox.js';
import { testDb } from './db.js';

/**
 * In-memory mailer plus the real outbox worker. The API only queues email; call `flush()`
 * to run the worker before asserting on `outbox`.
 */
export function memoryMailer() {
  const outbox: MailMessage[] = [];
  const mailer: Mailer = {
    async send(msg) {
      outbox.push(msg);
    },
  };
  const worker = createMailWorker(testDb, mailer);
  return { mailer, outbox, flush: () => worker.drain() };
}

function tokenFrom(msg: MailMessage, path: string) {
  const m = new RegExp(`${path}\\?token=([\\w-]+)`).exec(msg.text);
  if (!m) throw new Error(`no ${path} link in email`);
  return m[1]!;
}

/** Pulls the token out of the link in a reset email. */
export const resetTokenFrom = (msg: MailMessage) => tokenFrom(msg, 'reset-password');
/** Pulls the token out of the link in a verification email. */
export const verifyTokenFrom = (msg: MailMessage) => tokenFrom(msg, 'verify-email');
