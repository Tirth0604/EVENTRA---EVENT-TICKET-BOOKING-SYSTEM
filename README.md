# Eventra — Discover. Book. Experience.

An event ticket booking system: people browse upcoming concerts, matches, plays and talks, see how many seats are left and book tickets; administrators manage the event catalogue. Built for the Incubyte TDD kata with a test-first backend.

| | |
|---|---|
| **Backend** | Node 22 · TypeScript (strict) · Express 5 · Prisma 6 · PostgreSQL · JWT + HttpOnly cookie · Argon2id · Zod · Helmet · rate limiting · pino · OpenAPI/Swagger |
| **Frontend** | React 19 · Vite · TypeScript · Tailwind CSS 4 · React Router · TanStack Query · React Hook Form + Zod · Motion · Radix UI · Sonner |
| **Testing** | Vitest + Supertest (API, against a real PostgreSQL test database) · React Testing Library · Playwright |
| **Delivery** | Docker multi-stage images · Docker Compose · GitHub Actions |

> No payments are taken. A booking reserves seats only, and amounts shown as "booking value" are not collected revenue.

---

## Features

**Customers**
- Register and log in (Argon2id-hashed passwords, 2-hour JWT in an HttpOnly `SameSite=Strict` cookie).
- Browse and search events by name or venue, and filter by category, date range (IST days) and price. Results are paginated and sortable.
- Event pages show live availability. Sold-out and already-started events can't be booked, and the UI says why.
- Book any number of tickets up to the seats left, with an exact total preview; retries never double-book and a price change asks you to confirm again.
- My bookings: upcoming, past and cancelled tabs, booking detail, a calendar (.ics) download, and cancellation before the event starts.

**Administrators**
- A dashboard showing totals, seat utilisation, confirmed booking value, tickets by category and bookings per day.
- Create and edit events, add seats, and soft-delete events. Deletion is blocked while confirmed bookings exist, and so is moving an event with bookings into the past.

**Correctness guarantees (all covered by tests)**
- **No overselling:** booking is a single SQL statement (a conditional `UPDATE … WHERE seats_available >= n AND starts_at > now()` feeding the `INSERT`). Fifty concurrent requests for 10 seats produce exactly 10 bookings.
- **No double refunds:** cancellation is a single conditional statement, so ten concurrent cancels of one booking restore seats once.
- **The server never trusts the client** for ownership, role, price, total, status, availability or cancellation eligibility. Another user's booking returns `404`.
- **The database enforces the rules too:** CHECK constraints for prices, seat bounds, `total = unit × tickets` and cancellation consistency.

## API

Base path `/api`. Every response uses the envelope `{ success, message, data }` or `{ success: false, error: { code, message, details? } }`. Interactive docs are at **`/api/docs`** (OpenAPI JSON at `/api/docs.json`).

| Method | Path | Access |
|---|---|---|
| POST | `/auth/register` | public |
| POST | `/auth/login` · `/auth/logout` | public |
| GET | `/auth/me` | signed in |
| GET | `/events` · `/events/search` · `/events/:id` | signed in |
| POST | `/events` | admin |
| PUT / DELETE | `/events/:id` | admin |
| POST | `/events/:id/add-seats` | admin |
| POST | `/events/:id/book` | signed in |
| GET | `/bookings/me` · `/bookings/:id` | owner |
| POST | `/bookings/:id/cancel` | owner |
| GET | `/admin/stats` · `/admin/events` | admin |
| GET | `/health` · `/ready` | public |

Money is integer **paise** everywhere in the API. Times are UTC ISO-8601, and date-only filters are interpreted as whole days in IST.

## Running locally

Prerequisites: Node 22+, PostgreSQL 15+.

```bash
cp .env.example .env            # then set JWT_SECRET and the two database URLs
npm install
npx -w backend prisma generate
npm run db:migrate -w backend   # applies migrations to DATABASE_URL
npm run db:seed -w backend      # optional demo data (refuses to run with NODE_ENV=production)
npm run dev:backend             # http://localhost:4000  (Swagger: /api/docs)
npm run dev:frontend            # http://localhost:5173
```

**Demo accounts (seeded, local only):**
- Admin: `admin@example.com`, with the password from `SEED_ADMIN_PASSWORD`.
- Customers: `aarav@`, `diya@` and `kabir@example.com` (example.com is reserved for examples, so no real person gets their emails), with the password from `SEED_USER_PASSWORD`.

There is no public admin sign-up. Administrators come only from the seed script, or from promoting a user directly in the database.

### With Docker

```bash
cp .env.example .env            # set JWT_SECRET, POSTGRES_PASSWORD, SEED_* passwords
docker compose up --build       # http://localhost:8080 (local preview; production setup: docs/operations.md)
docker compose run --rm seed    # optional demo data
```

The API container runs `prisma migrate deploy` on start. nginx serves the SPA and proxies `/api` on the same origin.

## Email and Google sign-in (optional)

Both are off until configured in `.env`; the app works without them.

**Email (Gmail).** Account emails: welcome on sign-up, a sign-in alert with device and IP, a password-reset link, and a confirmation after any password change.
1. Turn on 2-Step Verification for the Gmail account.
2. Create an App Password (Google Account → Security → App passwords).
3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<your address>`, `SMTP_PASS=<the 16-character app password>`, `MAIL_FROM="Eventra <your address>"`.

With `SMTP_HOST` empty, emails are written to the API log instead (handy for trying the reset flow locally).

**Google sign-in.**
1. Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID → Web application.
2. Add `http://localhost:5173` (and your production URL) under Authorised JavaScript origins.
3. Put the client ID in both `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`, then restart both servers.

The backend verifies Google's ID token (signature, audience, expiry) and only accepts verified emails. An existing account with the same email is linked. Administrator accounts must sign in with their password.

**Password reset.** Reset links are single-use, expire after 30 minutes, and only a SHA-256 hash of the token is stored. The forgot-password endpoint answers the same way whether or not an account exists. A reset or change signs out every session issued before it.

## Testing

```bash
npm test -w backend              # API + concurrency tests (needs TEST_DATABASE_URL pointing at a *_test database)
npm run test:coverage -w backend
npm test -w frontend             # component + unit tests (jsdom)
npm test -w e2e                  # Playwright; needs a migrated + seeded DATABASE_URL
```

The backend suite refuses to run unless `TEST_DATABASE_URL` ends in `_test`, and it truncates tables between tests. Results from real runs are in [docs/test-report.md](docs/test-report.md). The RED → GREEN history is in [docs/tdd-log.md](docs/tdd-log.md) and in the git log.

## Project layout

```
backend/   Express API — modules/{auth,events,bookings,admin}, prisma/ schema, migrations, seed
frontend/  React SPA — pages/, components/, features/, api/ client
e2e/       Playwright smoke tests
docs/      architecture, TDD log, requirements traceability, test report
```

More detail: [docs/architecture.md](docs/architecture.md) · [docs/requirements-traceability.md](docs/requirements-traceability.md)

## Design

The frontend borrows from box-office ticket stock: beige card, near-black print and a single forest-green accent for actions. Ochre and oxblood appear only as status colours (limited seats, sold out). Events are drawn as tickets with notched stubs and perforations. Motion is limited to one page-load sequence on the landing page plus feedback on user actions, and it honours `prefers-reduced-motion`. Text colour pairs meet WCAG AA in both the light and dark themes.

## Screenshots

_To be added to `docs/screenshots/` from the running app._

---

## My AI Usage

> ⚠️ **Draft written by the AI assistant. Please review, correct and rewrite this section in your own words before submitting.** Only you know how you actually directed, checked and changed the work.

**Tools used**
- Claude Code (Claude Opus) in the Claude desktop app. It did most of the scaffolding, implementation, tests, in-browser QA and documentation under my direction.
- _Add any other tools you used (e.g. ChatGPT for planning, Copilot), and what for._

**How I used them**
- I wrote a detailed specification (stack, endpoints, security rules, TDD workflow and deliverables) and gave it to the assistant as the master prompt.
- The assistant worked test-first on the backend. For each feature it committed a failing test suite (RED) and then the implementation (GREEN), with refactors where useful. The recorded RED/GREEN results are in `docs/tdd-log.md`. Commits it helped write carry a `Co-Authored-By` trailer.
- The frontend was built first and tested afterwards, so its 36 tests are regression tests, not TDD.
- I reviewed the UI in the browser and asked for design changes. The palette went from a dark neon theme to beige, then to a minimal beige-and-black scheme with one accent.
- _Describe what you reviewed, rejected, or fixed yourself._

**Reflection**
- _Your own view: where AI sped you up, where it got things wrong, and what you verified by hand._

The original conversation is exported in [`prompts/`](prompts/).
