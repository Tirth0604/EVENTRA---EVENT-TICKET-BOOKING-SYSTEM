import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import type { Env } from './config/env.js';
import type { Db } from './database/prisma.js';
import { systemClock, type Clock } from './utils/clock.js';
import { logger } from './utils/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { buildRoutes } from './routes.js';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './docs/openapi.js';
import { googleVerifier, type VerifyGoogleToken } from './modules/auth/google.js';

export interface AppDeps {
  db: Db;
  env: Env;
  clock?: Clock;
  verifyGoogleToken?: VerifyGoogleToken;
}

export function createApp({
  db,
  env,
  clock = systemClock,
  verifyGoogleToken = env.GOOGLE_CLIENT_ID ? googleVerifier(env.GOOGLE_CLIENT_ID) : undefined,
}: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = (req.headers['x-request-id'] as string) || randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );
  // API docs (served before the strict CSP so the Swagger UI assets load)
  app.get('/api/docs.json', (_req, res) => res.json(openApiDocument));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, { customSiteTitle: 'Eventra API' }),
  );

  app.use(helmet());
  const origins = env.CORS_ORIGINS.split(',').map((o) => o.trim());
  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Every API response is per-user or changes often: never let a browser or proxy cache it.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', buildRoutes({ db, env, clock, verifyGoogleToken }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
