import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('2h'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /** Public URL of the web app, used in email links. */
  APP_URL: z.string().url().default('http://localhost:5173'),
  /** SMTP (e.g. Gmail: smtp.gmail.com, port 465, an App Password). Unset = emails are only logged. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('Eventra <no-reply@example.com>'),
  /** Brevo transactional email API key; used instead of SMTP when set. MAIL_FROM must be a verified Brevo sender. */
  // docker compose passes unset variables as '': treat that as not set.
  BREVO_API_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(1).optional()),
  /** OAuth client ID from Google Cloud Console. Unset = Google sign-in disabled. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  /**
   * Run a production build on this machine only (docker compose on localhost): skips the HTTPS and SMTP
   * requirements. Refused unless every address is localhost, so it can't weaken a real deployment.
   */
  LOCAL_PREVIEW: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
});

export type Env = z.infer<typeof envSchema>;

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;
const isHttps = (u: string) => u.startsWith('https://') && !LOCAL.test(u);

/** Settings that have development defaults but must be set deliberately in production. */
function productionProblems(env: Env, source: NodeJS.ProcessEnv) {
  const problems: string[] = [];
  if (env.LOCAL_PREVIEW) {
    const urls = [env.APP_URL, ...env.CORS_ORIGINS.split(',').map((o) => o.trim())];
    if (urls.every((u) => LOCAL.test(u))) return problems;
    problems.push('LOCAL_PREVIEW: only allowed when APP_URL and CORS_ORIGINS are all localhost');
  }
  const mailKeys = source.BREVO_API_KEY
    ? (['MAIL_FROM'] as const)
    : (['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM'] as const);
  for (const key of [...mailKeys, 'APP_URL'] as const) {
    if (!source[key])
      problems.push(`${key}: required in production${key.startsWith('SMTP') ? ' (or set BREVO_API_KEY)' : ''}`);
  }
  if (source.APP_URL && !isHttps(env.APP_URL))
    problems.push('APP_URL: must be the public https:// address in production');
  if (env.CORS_ORIGINS.split(',').some((o) => !isHttps(o.trim())))
    problems.push('CORS_ORIGINS: must list https:// origins in production');
  if (!env.COOKIE_SECURE)
    problems.push('COOKIE_SECURE: must be true in production (cookies over HTTPS only)');
  return problems;
}

/** Validates process.env once and fails fast with a readable message. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    const problems = productionProblems(parsed.data, source);
    if (problems.length)
      throw new Error(
        `Invalid production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
      );
  }
  return parsed.data;
}
