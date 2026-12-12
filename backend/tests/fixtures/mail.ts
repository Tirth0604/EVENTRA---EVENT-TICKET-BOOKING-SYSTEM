import type { MailMessage, Mailer } from '../../src/modules/mail/mailer.js';

/** In-memory mailer: records every message instead of sending it. */
export function memoryMailer() {
  const outbox: MailMessage[] = [];
  const mailer: Mailer = {
    async send(msg) {
      outbox.push(msg);
    },
  };
  return { mailer, outbox };
}

/** Pulls the reset token out of the link in a reset email. */
export function resetTokenFrom(msg: MailMessage) {
  const m = /reset-password\?token=([\w-]+)/.exec(msg.text);
  if (!m) throw new Error('no reset link in email');
  return m[1]!;
}
