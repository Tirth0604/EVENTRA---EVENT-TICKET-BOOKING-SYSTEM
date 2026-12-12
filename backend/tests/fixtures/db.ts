import { createPrisma } from '../../src/database/prisma.js';

export const testDb = createPrisma(process.env.TEST_DATABASE_URL);

export async function resetDatabase() {
  await testDb.$executeRawUnsafe(
    'TRUNCATE TABLE rate_limits, audit_logs, email_outbox, bookings, events, users RESTART IDENTITY CASCADE',
  );
}
