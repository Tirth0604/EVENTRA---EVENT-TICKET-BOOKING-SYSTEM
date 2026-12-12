import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { AppError, type ErrorCode } from '../errors/AppError.js';

type Source = 'body' | 'query' | 'params';

/**
 * Validates a request part with Zod and stores the parsed value on res.locals.<source>.
 * (Express 5 makes req.query a read-only getter, so parsed values live on res.locals.)
 */
export function validate<S extends ZodTypeAny>(
  source: Source,
  schema: S,
  code: ErrorCode = 'VALIDATION_ERROR',
): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        field: i.path.join('.') || source,
        message: i.message,
      }));
      return next(AppError.badRequest(code, details[0]?.message ?? 'Invalid request.', details));
    }
    res.locals[source] = result.data as z.infer<S>;
    next();
  };
}
