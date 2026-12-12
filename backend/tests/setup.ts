import { afterAll, beforeEach } from 'vitest';
import { testDb, resetDatabase } from './fixtures/db.js';

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await testDb.$disconnect();
});
