import { loadEnv } from './config/env.js';
import { createPrisma } from './database/prisma.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';
import { createMailer } from './modules/mail/mailer.js';
import { createMailWorker } from './modules/mail/outbox.js';
import { pruneRateLimits } from './middleware/rateLimit.js';

const env = loadEnv();
const db = createPrisma();
const app = createApp({ db, env });

const server = app.listen(env.PORT, () => logger.info(`Eventra API listening on :${env.PORT}`));
const stopMail = createMailWorker(db, createMailer(env)).start();

// Housekeeping: drop sessions and links that expired more than a day ago.
async function prune() {
  const cutoff = new Date(Date.now() - 24 * 3600_000);
  const [sessions, tokens, limits] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: cutoff } } }),
    db.authToken.deleteMany({ where: { expiresAt: { lt: cutoff } } }),
    pruneRateLimits(db),
  ]);
  logger.info({ sessions: sessions.count, tokens: tokens.count, rateLimits: limits }, 'pruned expired rows');
}
const pruneTimer = setInterval(
  () => void prune().catch((err: unknown) => logger.error({ err }, 'prune failed')),
  3600_000,
);
pruneTimer.unref();

process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled promise rejection'));

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down gracefully');
  stopMail();
  clearInterval(pruneTimer);
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
