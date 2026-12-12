import { execSync } from 'node:child_process';

/** Applies pending migrations to the isolated test database once per run (tables are truncated per test). */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !/_test\b/i.test(url)) {
    throw new Error('TEST_DATABASE_URL must be set and point to a dedicated *_test database.');
  }
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
