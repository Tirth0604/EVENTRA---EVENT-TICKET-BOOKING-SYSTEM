# Operations runbook

What a production deployment of Eventra needs, and how to back it up, roll it back, watch it and load-test it.
Commands are POSIX shell; the PostgreSQL client tools (`psql`, `pg_dump`, `pg_restore`) must be on `PATH`.

## 1. Production configuration

The API refuses to start with `NODE_ENV=production` unless all of these hold (see `backend/src/config/env.ts`):

| Variable | Requirement |
|---|---|
| `APP_URL` | The public `https://` address of the web app (used in email links) |
| `CORS_ORIGINS` | Comma-separated `https://` origins allowed to call the API |
| `COOKIE_SECURE` | `true` (session cookie only sent over HTTPS) |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | A real mail provider; without them email would silently go nowhere. Alternatively `BREVO_API_KEY` + `MAIL_FROM` (a verified Brevo sender) |
| `JWT_SECRET` | 32+ random characters, unique per environment |
| `DATABASE_URL` | The production database |

`LOCAL_PREVIEW=true` relaxes the HTTPS and SMTP rules for `docker compose` on one machine. It is refused if any of
`APP_URL` / `CORS_ORIGINS` is not `localhost`, so it cannot weaken a real deployment. Never set it in production.

Frontend build-time values (public, not secrets): `VITE_GOOGLE_CLIENT_ID`, `VITE_SUPPORT_EMAIL`.

### HTTPS and headers
TLS terminates in front of the `web` container (load balancer or reverse proxy), which must forward
`X-Forwarded-Proto`. nginx serves the SPA with a Content-Security-Policy, HSTS, `nosniff`, a referrer policy and
`frame-ancestors 'none'` (`frontend/security-headers.conf`). Every `/api` response carries `Cache-Control: no-store`.
The API trusts one proxy hop (`trust proxy = 1`) for client IPs used in rate limiting and sign-in alerts.

### Google sign-in
In Google Cloud Console → Credentials → your OAuth web client, add every origin users load the app from to
**Authorised JavaScript origins**: `http://localhost:5173` for development, `http://localhost:8080` for the compose
preview, and the production `https://` origin. Set the same client ID as `GOOGLE_CLIENT_ID` (API) and
`VITE_GOOGLE_CLIENT_ID` (web build). Then check by hand with a real account: first sign-up, returning sign-in,
closing the popup, and connecting Google from the account page. Not yet verified end to end.

### Email
Use a transactional provider (or Gmail with an App Password for small volumes) and set SPF, DKIM and DMARC for the
`MAIL_FROM` domain. Check in a real inbox (desktop and phone): welcome + confirmation link, sign-in alert, password
reset, password changed, booking confirmed, booking cancelled, event changed. Not yet verified with a real provider.

## 2. Backup and restore

```sh
DATABASE_URL=postgresql://... scripts/backup.sh /secure/location/eventra-$(date -u +%F).dump
scripts/restore.sh /secure/location/eventra-2026-12-13.dump postgresql://.../eventra_restore
```

- Run backups at least daily, keep them off the database host, encrypted, with retention that matches your policy.
  A managed database's point-in-time recovery is better still; keep these dumps as a second line.
- `restore.sh` replaces everything in the target in one transaction. Restore into a new database first, check it,
  then point the API at it (or stop the API before restoring over the live one).
- **Tested:** the development database (6 users, 25 events, 131 bookings, 7 migrations) was dumped and restored into
  a scratch database; every row count and the sum of booking totals matched.
- Test a restore at least monthly: an untested backup is not a backup.

## 3. Migrations and rollback

Deploys run `prisma migrate deploy` before the API starts (see `backend/Dockerfile`). Migrations are forward-only
in normal operation. To undo one:

1. Deploy the previous application version (old code must not depend on the newer schema).
2. Take a backup (section 2).
3. Apply the down script(s), newest first: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 < backend/prisma/rollbacks/<migration>.down.sql`
4. Tell Prisma: `npx -w backend prisma migrate resolve --rolled-back <migration>`
5. Re-deploying the newer version later re-applies the migration.

Each down script says what data it loses. `scripts/check-migration-rollbacks.sh` proves every down script restores
the exact schema of the previous migration (compared with `pg_dump --schema-only`, including CHECK constraints) and
that the migration re-applies cleanly afterwards; CI runs it. Every new migration needs a matching down script.

## 4. Monitoring and alerts

| Signal | Source | Alert when |
|---|---|---|
| Liveness | `GET /api/health` | non-200 for 2 minutes |
| Readiness | `GET /api/ready` (`database`, `email.pending`, `email.failed`) | 503, or `email.failed` > 0, or `email.pending` growing for 15 minutes |
| Email delivery | log events `email.delivery_failed`, `email.retry_scheduled` | any `email.delivery_failed` |
| Errors | JSON logs at level `error` (unhandled rejections included) | any |
| Rate limiting | `429 RATE_LIMITED` responses | sudden spikes (credential stuffing) |

Logs are JSON (pino) on stdout with a request id; ship them to your log platform and build the alerts there.

## 5. Rate limiting

Sign-in, registration, password and verification endpoints share one limit per client IP
(`AUTH_RATE_LIMIT_MAX` per 15 minutes). Counters live in the `rate_limits` table, so every API instance enforces
the same limit; expired rows are pruned hourly.

## 6. Load test

`scripts/load-test.mjs` runs against a non-production API (it creates users, an event and bookings):

```sh
API=http://localhost:4100 ADMIN_EMAIL=... ADMIN_PASSWORD=... USER_EMAIL=... USER_PASSWORD=... node scripts/load-test.mjs
```

Result on 13 Dec 2026, one API process (`NODE_ENV=production`) and PostgreSQL 18 on the same Windows development
machine, which was also running other workloads:

- Authenticated event search, 50 concurrent clients for 15 s: **1,161 req/s, p50 37 ms, p95 77 ms, p99 103 ms,
  0 non-200 responses**.
- Booking race, 150 users each booking 1 ticket of a 50-seat event at once: **exactly 50 confirmed, 100 rejected
  with 409, 0 seats left, no 5xx**, in 372 ms.

Repeat on production-like hardware before launch; these numbers only show the order of magnitude.

## 7. Known gaps before launch

- The Docker images and compose stack were not built or run in the latest round (Docker was not running on the
  development machine). Build and run them once (`docker compose up --build`) before relying on them.
- Real Google sign-in and real SMTP delivery need the owner's credentials and have not been verified (section 1).
- Cross-browser checks on Safari/iOS are manual (see the e2e README); Chromium and Firefox run in Playwright.
