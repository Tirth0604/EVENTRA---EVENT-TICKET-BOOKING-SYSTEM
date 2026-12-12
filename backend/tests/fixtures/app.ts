import { createApp } from '../../src/app.js';
import type { Env } from '../../src/config/env.js';
import type { Clock } from '../../src/utils/clock.js';
import type { Mailer } from '../../src/modules/mail/mailer.js';
import type { VerifyGoogleToken } from '../../src/modules/auth/google.js';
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
  APP_URL: 'http://localhost:5173',
  SMTP_PORT: 465,
  MAIL_FROM: 'Eventra <no-reply@eventra.test>',
};

const nullMailer: Mailer = { send: async () => {} };

export function buildTestApp(
  opts: { clock?: Clock; env?: Partial<Env>; mailer?: Mailer; verifyGoogleToken?: VerifyGoogleToken } = {},
) {
  return createApp({
    db: testDb,
    env: { ...testEnv, ...opts.env },
    clock: opts.clock,
    mailer: opts.mailer ?? nullMailer,
    verifyGoogleToken: opts.verifyGoogleToken,
  });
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
