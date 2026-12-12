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

/** SMTP mailer (Gmail works with an App Password). Without SMTP_HOST, emails are written to the log instead. */
export function createMailer(env: Env): Mailer {
  if (!env.SMTP_HOST) {
    return {
      async send(msg) {
        logger.info({ to: msg.to, subject: msg.subject, text: msg.text }, 'Email not sent (SMTP_HOST is not set)');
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

/** Sends without blocking the request; a mail failure must never fail login or sign-up. */
export function deliver(mailer: Mailer, msg: MailMessage) {
  mailer.send(msg).catch((err: unknown) => logger.error({ err, to: msg.to, subject: msg.subject }, 'Email delivery failed'));
}
