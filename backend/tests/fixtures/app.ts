import { createApp } from '../../src/app.js';
import type { Env } from '../../src/config/env.js';
import type { Clock } from '../../src/utils/clock.js';
import { testDb } from './db.js';

export const testEnv: Env = {
  NODE_ENV: 'test',
  PORT: 0,
  DATABASE_URL: process.env.TEST_DATABASE_URL!,
  JWT_SECRET: 'test-secret-that-is-definitely-longer-than-32-chars',
  JWT_EXPIRES_IN: '1h',
  CORS_ORIGINS: 'http://localhost:5173',
  AUTH_RATE_LIMIT_MAX: 10_000,
  COOKIE_SECURE: false,
};

export function buildTestApp(opts: { clock?: Clock; env?: Partial<Env> } = {}) {
  return createApp({ db: testDb, env: { ...testEnv, ...opts.env }, clock: opts.clock });
}

/** A controllable clock for deterministic time-boundary tests. */
export function fixedClock(start: Date) {
  let now = new Date(start);
  const clock: Clock = () => new Date(now);
  return {
    clock,
    set(d: Date) {
      now = new Date(d);
    },
  };
}
