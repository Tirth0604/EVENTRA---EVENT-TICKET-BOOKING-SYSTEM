import { loadEnv } from './config/env.js';
import { createPrisma } from './database/prisma.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

const env = loadEnv();
const db = createPrisma();
const app = createApp({ db, env });

const server = app.listen(env.PORT, () => logger.info(`Eventra API listening on :${env.PORT}`));

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down gracefully');
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
