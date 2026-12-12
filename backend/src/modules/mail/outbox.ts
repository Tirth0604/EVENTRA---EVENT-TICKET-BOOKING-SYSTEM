import type { Prisma } from '@prisma/client';
import type { Db } from '../../database/prisma.js';
import { logger } from '../../utils/logger.js';
import type { MailMessage, Mailer } from './mailer.js';

type Tx = Db | Prisma.TransactionClient;

/** Queues an email. Pass the transaction client so the email commits (or rolls back) with the change it describes. */
export async function enqueueEmail(db: Tx, kind: string, msg: MailMessage) {
  await db.emailOutbox.create({
    data: { kind, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html },
  });
}

type Row = {
  id: string;
  kind: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  attempts: number;
  created_at: Date;
};

/** Delivers queued email with exponential backoff (30s, 1m, 2m, ...). Safe to run on several instances at once. */
export function createMailWorker(
  db: Db,
  mailer: Mailer,
  opts: { maxAttempts?: number; batchSize?: number } = {},
) {
  const maxAttempts = opts.maxAttempts ?? 8;
  const batchSize = opts.batchSize ?? 20;

  async function runOnce() {
    // Lease due rows; SKIP LOCKED + the lease keep two workers from taking the same email.
    const rows = await db.$queryRaw<Row[]>`
      UPDATE email_outbox SET locked_until = now() + interval '2 minutes'
       WHERE id IN (SELECT id FROM email_outbox
                     WHERE status = 'PENDING' AND next_attempt_at <= now()
                       AND (locked_until IS NULL OR locked_until < now())
                     ORDER BY created_at LIMIT ${batchSize} FOR UPDATE SKIP LOCKED)
   RETURNING id, kind, "to", subject, text, html, attempts, created_at`;
    rows.sort((a, b) => a.created_at.getTime() - b.created_at.getTime()); // RETURNING order is unspecified

    for (const row of rows) {
      const attempts = row.attempts + 1;
      try {
        await mailer.send({ to: row.to, subject: row.subject, text: row.text, html: row.html });
        await db.emailOutbox.update({
          where: { id: row.id },
          data: {
            status: 'SENT',
            attempts,
            sentAt: new Date(),
            lockedUntil: null,
            text: null,
            html: null,
            lastError: null,
          },
        });
        logger.info({ emailId: row.id, kind: row.kind, attempts }, 'email.sent');
      } catch (err) {
        const lastError = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        const failed = attempts >= maxAttempts;
        await db.emailOutbox.update({
          where: { id: row.id },
          data: failed
            ? { status: 'FAILED', attempts, lastError, lockedUntil: null, text: null, html: null }
            : {
                attempts,
                lastError,
                lockedUntil: null,
                nextAttemptAt: new Date(Date.now() + 30_000 * 2 ** (attempts - 1)),
              },
        });
        if (failed)
          logger.error(
            { emailId: row.id, kind: row.kind, attempts, lastError },
            'email.delivery_failed',
          );
        else
          logger.warn(
            { emailId: row.id, kind: row.kind, attempts, lastError },
            'email.retry_scheduled',
          );
      }
    }
    return rows.length;
  }

  return {
    runOnce,
    /** Sends everything currently due. */
    async drain() {
      while ((await runOnce()) > 0);
    },
    async stats() {
      const [pending, failed] = await Promise.all([
        db.emailOutbox.count({ where: { status: 'PENDING' } }),
        db.emailOutbox.count({ where: { status: 'FAILED' } }),
      ]);
      return { pending, failed };
    },
    /** Polls the queue; returns a stop function. */
    start(intervalMs = 2000) {
      let busy = false;
      const timer = setInterval(() => {
        if (busy) return;
        busy = true;
        runOnce()
          .catch((err: unknown) => logger.error({ err }, 'email.worker_error'))
          .finally(() => (busy = false));
      }, intervalMs);
      return () => clearInterval(timer);
    },
  };
}

export type MailWorker = ReturnType<typeof createMailWorker>;
