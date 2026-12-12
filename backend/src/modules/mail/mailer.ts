import nodemailer from 'nodemailer';
import type { Env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(msg: MailMessage): Promise<void>;
}

/**
 * SMTP mailer (Gmail works with an App Password). Without SMTP_HOST (local development only;
 * production refuses to start) emails are logged instead: metadata only, because bodies hold
 * single-use links. In development the body is logged too so you can click the links.
 */
export function createMailer(env: Env): Mailer {
  if (env.BREVO_API_KEY) return brevoMailer(env.BREVO_API_KEY, env.MAIL_FROM);
  if (!env.SMTP_HOST) {
    return {
      async send(msg) {
        const body = env.NODE_ENV === 'development' ? { text: msg.text } : {};
        logger.info(
          { to: msg.to, subject: msg.subject, ...body },
          'Email not sent (SMTP_HOST is not set)',
        );
      },
    };
  }
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return {
    async send(msg) {
      await transport.sendMail({ from: env.MAIL_FROM, ...msg });
    },
  };
}

/** "Eventra <tickets@example.com>" -> { name, email } */
function parseFrom(from: string) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1] || undefined, email: m[2]! } : { email: from.trim() };
}

/** Brevo transactional email over HTTPS. A failed send throws, so the outbox retries it. */
function brevoMailer(apiKey: string, from: string): Mailer {
  const sender = parseFrom(from);
  return {
    async send(msg) {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender,
          to: [{ email: msg.to }],
          subject: msg.subject,
          textContent: msg.text,
          htmlContent: msg.html,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        throw new Error(`Brevo rejected the email (HTTP ${res.status}): ${detail}`);
      }
    },
  };
}
