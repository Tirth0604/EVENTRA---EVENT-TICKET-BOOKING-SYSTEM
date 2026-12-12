import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../errors/AppError.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound('NOT_FOUND', `Route ${req.method} ${req.path} not found.`));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }
  // Malformed JSON body / oversized payloads from express.json()
  if (err?.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Malformed JSON body.' },
      });
  }
  if (err?.type === 'entity.too.large') {
    return res
      .status(413)
      .json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Request body too large.' },
      });
  }
  req.log?.error({ err }, 'Unhandled error');
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
};
