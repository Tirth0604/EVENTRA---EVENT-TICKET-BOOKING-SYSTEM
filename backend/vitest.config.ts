import { readFileSync, existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

/** Load ../.env (without overriding real env vars) so tests and globalSetup see TEST_DATABASE_URL. */
function loadDotEnv() {
  const file = new URL('../.env', import.meta.url);
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1]! in process.env)) process.env[m[1]!] = m[2]!;
  }
}
loadDotEnv();
process.env.NODE_ENV = 'test';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/globalSetup.ts'],
    setupFiles: ['./tests/setup.ts'],
    fileParallelism: false, // all suites share one isolated PostgreSQL database
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/docs/**'],
      reporter: ['text', 'json-summary', 'html', 'lcov'],
      // Ratchet: just under today's numbers (95% statements, 84% branches).
      thresholds: { statements: 92, branches: 80, functions: 90, lines: 92 },
    },
  },
});
