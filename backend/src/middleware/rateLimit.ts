import { rateLimit, type Options, type Store } from 'express-rate-limit';
import type { Db } from '../database/prisma.js';
import { AppError } from '../errors/AppError.js';

/**
 * Keeps counters in PostgreSQL so all API instances share one limit.
 * One upsert per request: a window that has expired starts again at 1.
 */
export class PgRateLimitStore implements Store {
  private windowMs = 15 * 60 * 1000;
  localKeys = false;
  constructor(
    private readonly db: Db,
    readonly prefix: string,
  ) {}

  init(options: Options) {
    this.windowMs = options.windowMs;
  }

  async increment(key: string) {
    const k = this.prefix + key;
    const [row] = await this.db.$queryRaw<{ hits: number; reset_at: Date }[]>`
      INSERT INTO rate_limits (key, hits, reset_at)
      VALUES (${k}, 1, now() + ${this.windowMs}::int * interval '1 millisecond')
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.hits + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= now() THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING hits, reset_at`;
    return { totalHits: row!.hits, resetTime: row!.reset_at };
  }

  async decrement(key: string) {
    await this.db.$executeRaw`UPDATE rate_limits SET hits = greatest(hits - 1, 0) WHERE key = ${this.prefix + key}`;
  }

  async resetKey(key: string) {
    await this.db.$executeRaw`DELETE FROM rate_limits WHERE key = ${this.prefix + key}`;
  }
}

/** Deletes expired counters; run periodically. */
export const pruneRateLimits = (db: Db) => db.$executeRaw`DELETE FROM rate_limits WHERE reset_at < now()`;

export function createRateLimiter(limit: number, store?: Store, windowMs = 15 * 60 * 1000) {
  return rateLimit({
    windowMs,
    limit,
    store,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(
        new AppError(
          429,
          'RATE_LIMITED',
          'Too many attempts. Please wait a few minutes and try again.',
        ),
      ),
  });
}
