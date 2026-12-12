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
