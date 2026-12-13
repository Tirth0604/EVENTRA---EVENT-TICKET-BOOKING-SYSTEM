# EVENTRA: QA, security and accessibility audit

Audit date: 13 December 2026 (IST). Auditor: Claude Code (Claude Opus 5.5), acting as an independent tester.
No defects were fixed during this audit; every finding below is recorded with reproduction steps for a later fix.

> **Independence caveat.** The same AI assistant wrote most of this codebase earlier in the same session. The checks
> below were run fresh against the current commit, but a separate human review is still advisable.

## Executive summary

| Area | Status | Decisive reasons |
|---|---|---|
| Assessment: mandatory functionality | **PASS** | All 11 mandatory endpoints behave as specified (147 API checks, 269 backend tests, real PostgreSQL concurrency tests) |
| Assessment: mandatory submission deliverables | **FAIL** | `prompts/` empty, `docs/screenshots/` empty, `docs/test-report.md` missing (README links to it), "My AI Usage" still an unedited AI draft (F-02) |
| Extended features | **PASS with gaps** | Email through Brevo: provider accepted all 9 types; inbox arrival reported by the owner, content not inspected by the auditor. Google sign-in: **BLOCKED** (not configured) |
| Production readiness | **NOT READY** | Default `docker compose up` crashes the API (F-01); Google sign-in unverified (F-05); no alerting configured (F-06); no HTTPS production deployment exists to test; sender uses a `@gmail.com` address (F-07) |

Findings: **0 Critical, 2 High, 5 Medium, 8 Low.**

## Fix status (after the audit)

| Finding | Status | Regression test | Retest evidence |
|---|---|---|---|
| F-01 Docker crash on empty `BREVO_API_KEY` | **Fixed** | `env.test.ts`: empty key counts as unset; production still refuses with no provider | `docker compose up --build --wait` with no key: api healthy, `/api/ready` 200 through nginx, seed ran, admin login 200 |
| F-15 CI never started the containers | **Fixed** (pending first CI run) | CI Docker job now runs `docker compose up --wait` and checks `/api/ready` | runs on next push |
| F-03 Horizontal scrolling at 320–390 px | **Fixed** | e2e `narrow phones (320, 375, 390 px)` over `/events`, `/bookings`, `/account`, `/admin`, `/admin/events`, `/admin/events/new` | RED: `/events` +38 px, `/bookings` +5 px, `/admin/events` +74/+19/+4 px; GREEN: 0 everywhere; full e2e 30 passed, 4 skipped |
| F-04 Demo accounts on `eventra.dev` | **Fixed** | `seed.test.ts`: every seed address ends in `@example.com` | compose seed created `admin@`, `aarav@`, `diya@`, `kabir@example.com` |

Suites after the fixes: backend 273 passed (95.01 % statements), frontend 78 passed, lint and typecheck clean.
A local `.env` copied from the old example may still set `SEED_ADMIN_EMAIL=admin@eventra.dev`; change it to `admin@example.com`.

## 1. Environment and exact commit

| Item | Value |
|---|---|
| Commit audited | `75fed6a4f78d529f42a3710cf411bd6882dd3515` (local `main`; 1 commit ahead of `origin/main`, which is at `74119d0`) |
| Working tree | One uncommitted change made before the audit: `docker-compose.yml` web port made configurable (`WEB_PORT`) |
| History | 46 commits; first commit `b835547`, 12 Dec 2026 17:02:58 +0530 |
| OS | Windows 11 Home 10.0.26300 |
| Node / npm | v24.13.1 / 11.8.0 (CI and Docker images use Node 22) |
| Database | PostgreSQL 18.4 (local); PostgreSQL 17 in Docker and CI |
| Docker | 29.10.1 (Docker Desktop) |
| Browsers | Playwright 1.66.0: Chrome for Testing 160.0.8195.19, WebKit 27.2, Firefox 162.0 (crashes locally, see §5) |
| Isolated test data | Databases `eventra_test` (suite), `eventra_mail` (API probe, own API on :4100 in `NODE_ENV=production` + `LOCAL_PREVIEW`, no email provider); Docker project `eventra-check` on :8090 |

## 2. Commands run and actual results

| Command | Result |
|---|---|
| `npm run lint` (backend `src`+`tests`, frontend `src`) | pass, 0 problems |
| `npm run typecheck` | pass |
| `npx vitest run --coverage` (backend) | **26 files, 269 passed, 0 failed.** Coverage: statements 95.00 %, branches 84.18 %, functions 93.38 %, lines 96.80 % |
| `npx vitest run --coverage` (frontend) | **14 files, 78 passed, 0 failed.** Coverage: statements 52.06 %, branches 52.34 %, functions 43.72 %, lines 54.13 % |
| `vite build` / backend `tsc` build | pass (warning: `react` vendor chunk 505 kB minified, 155 kB gzip) |
| `npm audit --omit=dev` and `npm audit` | 0 vulnerabilities (both) |
| Playwright, Chromium + WebKit (iPhone 13), against production build | **29 passed, 3 skipped** (desktop-only checks on the mobile profile), 0 failed |
| Playwright, Firefox (local) | 16 failed, all `browserContext.newPage: Target crashed` before any page loaded (environment; see §5) |
| API probe (`probe.mjs`, 147 checks) | 145 matched; the 2 mismatches were auditor expectation errors, both correct behaviour (argon2id not bcrypt; 400 not 401 for a wrong current password, as documented in OpenAPI) |
| Browser audit scripts (viewports, intro, theme, keyboard, XSS, account switch) | see §5 and §9 |
| `scripts/check-migration-rollbacks.sh` | not re-run in this audit; last run in CI on `74119d0`: pass |
| `docker compose up --build` (default config) | **FAIL**: API container exits (F-01) |
| `docker compose up` with a placeholder `BREVO_API_KEY` | api healthy, db healthy, web up; migrations applied; seed ran; login 200 |
| GitHub Actions CI on `74119d0` | success (quality, e2e on 3 browsers: 45 passed, 3 skipped; Docker images build) |

## 3. Requirement matrix

Evidence levels: **code** = code exists; **auto** = automated test passed; **browser** = browser flow passed; **external** = real third-party integration verified.

| ID | Requirement | Method | Evidence | Status | Defect |
|---|---|---|---|---|---|
| M-01 | Persistent database | Inspect config, Docker | PostgreSQL via Prisma; data survives restarts (Docker volume) | PASS | |
| M-02 | Registration | API probe AUTH-001…013 | valid 201, duplicate 409 (case-insensitive), missing/blank/malformed/wrong-type/weak 400, malformed JSON 400, no hash in response, unique index on `users.email` | PASS (auto + API) | |
| M-03 | Public registration always USER | Probe AUTH-004/005 | body `role: ADMIN` rejected/ignored; DB role never ADMIN | PASS | |
| M-04 | Login + token auth | Probe AUTH-016…028 | correct 200; wrong password and unknown email both 401 with identical message; tampered payload, `alg=none`, garbage token all 401; JWT has `exp` + `jti` (server-side session) | PASS | |
| M-05 | Protected APIs, USER/ADMIN roles | Probe EVENTS/ADMIN | unauthenticated 401, USER on admin routes 403 (create, update, delete, add-seats, stats, audit) | PASS | |
| M-06 | Create event | Probe EVENTS-0xx | admin 201; duplicate code 409 incl. case/whitespace variant and two concurrent creates (201 + 409); impossible date, missing timezone, past time, bad category, negative/fractional price, zero seats, `javascript:` URL, client `seatsAvailable` all 400 | PASS | |
| M-07 | Upcoming events | Probe | paginated, sorted ascending by start, no past or deleted events; sold-out still listed as `SOLD_OUT` | PASS | |
| M-08 | Search | Probe + e2e | case-insensitive name/venue partials; city/category/price/availability combine with AND; invalid/impossible dates, unknown sort key, min > max all 400; leap day 2028-02-29 accepted; `/events/search` and `/events/cities` resolve before `/:id` | PASS | |
| M-09 | Update event | Probe | own code 200; another event's code 409; seats cannot be overwritten (400); price change leaves existing bookings at their original price | PASS | |
| M-10 | Delete event | Probe | with confirmed booking 409; with only cancelled bookings 200; deleted event 404; its cancelled booking still readable | PASS | |
| M-11 | Book tickets | Probe BOOK | 2 tickets → total 100000 paise computed by server; seats −2 exactly; 0, −1, 1.5, "2", null, missing, 1e12, more than available all rejected with inventory unchanged; client `userId/status/totalPrice` 400; missing/deleted event 404; sold-out 409; started event 409 (incl. 2 s after start) | PASS | |
| M-12 | My bookings | Probe | only the caller's bookings; another user's detail and cancel return 404 | PASS | |
| M-13 | Owner-only cancel before start, exact seat restore | Probe | two simultaneous cancels → 200 + 409, seats restored once (+2); CANCELLED with `cancelledAt`; second cancel 409; cancel after start 409 with seats unchanged | PASS | |
| M-14 | Admin add seats | Probe | admin +5 → total 15 / available 15; USER 403; 0 and negative 400 | PASS | |
| M-15 | Responsive React/Tailwind frontend | Browser audit | 768–1920 px clean; **320 px overflow on `/events` and `/bookings`; 375/390 px overflow on `/admin/events`** | FAIL (partial) | F-03 |
| M-16 | TDD, git history, co-authorship | Git inspection | RED commit precedes GREEN for every cycle; 44/44 non-bot commits carry the Claude trailer; see F-10, F-11 | PASS with caveats | F-10, F-11 |
| M-17 | README, test report, screenshots, prompts | File inspection | README present; **test report missing, screenshots empty, prompts empty, AI-usage draft unedited** | FAIL | F-02 |
| X-01 | Email verification, resend | auto + probe | invalid token 400; flow covered by `auth.verification.test.ts` | PASS (auto) | |
| X-02 | Password recovery | auto + probe | forgot-password identical response for known/unknown email; invalid token 400; single-use, expiry, concurrency, DB-failure rollback covered by `auth.password.test.ts` | PASS (auto) | |
| X-03 | Session revocation | Probe | token from the same second as a password change → 401; older sessions 401; logout revokes the bearer token | PASS | |
| X-04 | CSRF | Probe | cookie-authenticated POST without `X-Requested-With: eventra` → 403; cookie `HttpOnly; SameSite=Strict` | PASS | |
| X-05 | Idempotency | Probe | same key → same booking + `Idempotent-Replayed: true`; same key, different data 409; malformed key 400; 5 simultaneous requests with one key → 1 booking, 2 seats | PASS | |
| X-06 | Price-change confirmation | Probe + unit | stale `expectedUnitPrice` → 409 `PRICE_CHANGED`, seats unchanged; UI reconfirmation covered by `eventDetail.test.tsx` | PASS | |
| X-07 | Admin audit history | Probe + e2e | entries for create, update, seats added; USER 403 | PASS | |
| X-08 | City filter on structured data | Probe | `city=Mumbai` excludes a Pune event with the same name | PASS | |
| X-09 | Transactional email via provider | Outbox + owner report | 9 emails accepted by Brevo (status SENT, 13 Dec 01:52 IST) after the account's IP allow-list was updated | PASS (external: accepted) / inbox content NOT TESTED by auditor | F-07 |
| X-10 | Google sign-in | Config | `POST /auth/google` → 503 (not configured); verifier tested with a local RSA key only | **BLOCKED** | F-05 |
| X-11 | Theme switch | Browser | applies and persists after reload (Chromium, WebKit) | PASS | |
| X-12 | Cinematic intro | Browser | shows on first visit; Escape and Skip end it (~0.5–0.7 s to hero); natural run ≈ 2.3 s; no replay on reload or route change; skipped under reduced motion | PASS | |

## 4. Findings

### High

**F-01 Default Docker setup crashes the API.**
- Affected: `docker-compose.yml` (`BREVO_API_KEY: ${BREVO_API_KEY:-}`), `backend/src/config/env.ts` (`BREVO_API_KEY: z.string().min(1).optional()`).
- Reproduce: clean clone, an env file without `BREVO_API_KEY`, `docker compose up --build`.
- Expected: API starts (email optional in the local preview). Actual: `Invalid environment configuration: BREVO_API_KEY: Too small: expected string to have >=1 characters`; api exits 1, web never starts.
- Impact: the documented Docker path is broken on `main`. Root cause: compose passes an empty string; the schema rejects empty strings. CI only builds images, so it was not caught (F-15).
- Fix: treat empty as unset (preprocess `'' → undefined`, as other optional settings effectively do). Regression test: `loadEnv({ ...base, BREVO_API_KEY: '' })` succeeds; add a CI step that starts the compose stack and waits for `/api/ready`.

**F-02 Mandatory submission deliverables missing.**
- Affected: `prompts/claude-code/` (empty), `docs/screenshots/` (empty), `docs/test-report.md` (missing; linked from README "Testing"), README "My AI Usage" (AI-written draft with placeholders; says the frontend has 36 tests, it has 78).
- Expected: complete original AI session exports, real screenshots, a real test report, the developer's own AI-usage description. Actual: as listed.
- Impact: the assessment submission is incomplete. Only the developer can export the original sessions and write the personal reflection; these must not be fabricated.
- Fix: export every AI session into `prompts/`; capture screenshots from the running app; write `docs/test-report.md` from real runs (the numbers in §2 can seed it); rewrite "My AI Usage" in the developer's words. Retest: files present, README links resolve.

### Medium

**F-03 Horizontal scrolling at narrow widths (WCAG 2.1 SC 1.4.10 Reflow).**
- Measured `scrollWidth − innerWidth`, Chromium and WebKit identical: 320 px → `/events` +38 px (category chip row), `/bookings` +5 px (Upcoming/Past/Cancelled switcher, 325 px wide), `/admin/events` +115 px; 375 px → `/admin/events` +60 px; 390 px → +45 px (header "Create event" link and card meta lines).
- Reproduce: sign in, set the viewport to 320×800, open `/events`, scroll horizontally.
- Fix: contain the chip scroller (no negative margin beyond the viewport), let the switcher shrink or wrap, wrap the admin header and card meta. Regression test: extend the e2e zoom test to 320 px over these pages.

**F-04 Demo accounts use a registrable domain.** Seed users are `admin@eventra.dev`, `aarav@eventra.dev`, etc. With a real email provider configured, sign-in alerts and booking emails go to whoever controls `eventra.dev`. Fix: use `example.com`/`.test` addresses in the seed. Regression test: assert seed emails end in a reserved domain.

**F-05 Google sign-in not configured or verified.** BLOCKED: no OAuth client ID. Verifier logic tested with a locally generated RSA key (expired, wrong audience, bad signature) only. Not tested: real popup, first sign-up, returning user, cancellation, account linking in a browser, production origin.

**F-06 No alerting configured.** `docs/operations.md` defines alerts (readiness, `email.delivery_failed`, error logs), but nothing sends them. Fix: an uptime check on `/api/ready` and a log alert in whatever platform hosts production.

**F-07 Sender is a `@gmail.com` address.** `MAIL_FROM` uses a Gmail address through Brevo; Gmail's DMARC policy makes this likely to land in spam elsewhere. The Brevo account also restricts API use to allow-listed IPs; a production server's IP must be added. Fix: send from a domain with SPF, DKIM and DMARC verified in Brevo.

### Low

- **F-08 Outbox reports "sent" without a provider.** With no provider (local preview only), the worker logs `email.sent` and marks rows SENT. Production startup requires a provider, so impact is limited to local runs. Fix: mark such rows `SKIPPED` or log `email.not_sent`.
- **F-09 Long unbroken words overflow event headings.** An event name containing a 40-character token overflowed `/events/:id` by 28 px at 320 px; normal names do not (0 px). Fix: `break-words` on headings.
- **F-10 TDD evidence weaker than described.** RED precedes GREEN in every cycle, but most RED→GREEN gaps are 1–5 minutes (tests and code drafted together, then committed in order); no explicit REFACTOR commits; `docs/tdd-log.md` records only the first 7 cycles. Earlier sessions' RED runs could not be re-verified by this audit; this session's RED runs were observed failing (e.g. Brevo RED: 3 failed).
- **F-11 Co-author trailer spacing.** All 44 non-bot commits have exactly one blank line before `Co-Authored-By` (git's default message cleanup collapses two blank lines into one). If the assessment requires two, commit with `--cleanup=verbatim`; existing history should not be rewritten.
- **F-12 Frontend lint skips `tests/`.** `frontend` `lint` runs `eslint src` only.
- **F-13 Slow 3G is slow.** Measured (production build, cold cache, Chromium): slow 4G + 4× CPU LCP 1.49 s (landing) / 3.58 s (events), within a 4 s budget; Slow 3G LCP 16.9 s / 28.5 s, FCP 7.5 s / 9.5 s (a loading shell shows meanwhile).
- **F-14 Large vendor chunk.** `react` chunk 505 kB minified (155 kB gzip), flagged by Vite.
- **F-15 CI never starts the containers.** The Docker job builds images only, which let F-01 reach `main`.

## 5. Browser and viewport matrix

| Check | Chromium 160 | WebKit 27.2 (iPhone 13 profile and desktop) | Firefox 162 |
|---|---|---|---|
| e2e suite (16 tests per project) | 16 pass (incl. axe WCAG 2.1 AA scans) | 13 pass, 3 skipped (desktop-only) | Local: BLOCKED (crashes on `about:blank`); CI on Linux: pass |
| 320 px | overflow (F-03) | overflow (F-03) | not tested |
| 375 / 390 px | `/admin/events` overflow | same | not tested |
| 768, 1024, 1440, 1920 px (10 pages each) | no overflow | no overflow | not tested |
| 200 % zoom (720 px) | pass (e2e) | n/a | not tested |
| Skip link | pass | Tab skips links (Safari default keyboard setting), not an app defect | not tested |
| Mobile menu Escape + focus return | pass | pass | not tested |
| Reduced motion | no intro, content immediate | same | not tested |
| Real iOS Safari, Android Chrome, screen reader | NOT TESTED (no device / assistive technology available to the auditor) | | |

## 6. API endpoint matrix (observed status codes)

| Endpoint | Observed |
|---|---|
| POST /api/auth/register | 201, 400 (missing, blank, malformed, wrong types, weak, bad JSON), 409 (duplicate, any case) |
| POST /api/auth/login | 200, 400, 401 (identical message for wrong password and unknown email); 429 covered by automated tests |
| GET /api/auth/me | 200, 401 (none, garbage, tampered, `alg=none`, revoked, superseded) |
| POST /api/auth/logout | 200; token then 401 |
| POST /api/auth/change-password | 200, 400 (weak; wrong current password = `INVALID_CREDENTIALS`), 403 (cookie without CSRF header) |
| POST /api/auth/forgot-password | same status and message for known and unknown emails |
| POST /api/auth/reset-password, /verify-email | 400 for invalid tokens |
| POST /api/auth/google | 503 (not configured) |
| POST /api/events | 201, 400 (10 invalid variants), 401, 403, 409 (duplicate, case/whitespace, concurrent) |
| GET /api/events, /events/search, /events/cities | 200, 400 (bad dates, sort key, price range), 401 |
| GET /api/events/:id | 200, 404 (unknown, non-UUID, deleted) |
| PUT /api/events/:id | 200, 400 (seats in body), 403, 409 (other event's code) |
| DELETE /api/events/:id | 200 (only cancelled bookings), 403, 409 (confirmed bookings) |
| POST /api/events/:id/book | 201, 400 (quantities, extra fields, bad idempotency key), 401, 404, 409 (sold out, started, stale price, reused key) |
| POST /api/events/:id/add-seats | 200, 400 (0, negative), 403 |
| GET /api/bookings/me | 200 (own only) |
| GET /api/bookings/:id | 200 (own, incl. cancelled on a deleted event), 404 (another user's) |
| POST /api/bookings/:id/cancel | 200, 404 (another user's), 409 (second cancel, started event) |
| GET /api/admin/stats, /admin/events, /admin/events/:id/audit | 200 admin, 403 user |
| GET /api/health, /api/ready | 200 |
| Unknown route | 404 JSON, no stack trace |
| OpenAPI | 28 documented operations, matching the 28 implemented routes one-to-one |

Headers observed: API `Cache-Control: no-store`, no `X-Powered-By`, Helmet CSP; foreign `Origin` gets no `Access-Control-Allow-Origin`; 200 kB body → 413. SPA (Docker nginx): CSP, HSTS, `nosniff`, referrer and permissions policies, COOP.

## 7. Database transaction and concurrency results (real PostgreSQL)

| Scenario | Result | Status |
|---|---|---|
| 5 seats, two simultaneous requests for 4 | 201 + 409; 1 seat left; 1 booking | PASS |
| 10 seats, 50 simultaneous one-ticket requests (50 users) | 10 × 201, 40 × 409; 0 seats; 10 bookings | PASS |
| Two simultaneous cancellations of one booking | 200 + 409; seats restored once (+2) | PASS |
| Five simultaneous bookings sharing one idempotency key | 1 booking, 2 seats taken | PASS |
| Cancel + book + add-seats + price edit at once | available = total − confirmed (no drift, not negative) | PASS |
| Two simultaneous event creations with one code | 201 + 409 | PASS |
| Invalid quantities, stale price, started event | inventory unchanged | PASS |
| Reset-password transaction under DB failure | covered by automated test (`auth.password.test.ts`), not re-run manually | PASS (auto) |

## 8. Authentication, Google and email results

- **Real (executed against the running API):** registration, login, JWT tampering, session revocation on logout and password change, CSRF, cookie flags, forgot-password enumeration resistance.
- **Mocked only:** Google ID-token verification (real `google-auth-library`, locally generated RSA key); Google account-linking rules (integration tests with a stub verifier).
- **Real provider:** Brevo accepted 9 emails (welcome + confirmation link, sign-in alert ×2, reset link, password changed, booking confirmed ×2, booking cancelled, event changed). The first 3 attempts were rejected with HTTP 401 until the account's IP allow-list included this machine; the outbox retried and sent on attempt 4. Inbox arrival: **reported by the owner, not inspected by the auditor**. Not tested: rendering on mobile, spam placement, escaping of user content in the delivered HTML, link clicks from the email.
- **Logs:** at info level in production mode, reset and verification links did not appear (0 occurrences); only recipient and subject are logged.

## 9. Accessibility and performance (measured values only)

- axe-core WCAG 2.1 A/AA: 0 violations on `/`, `/login`, `/register`, `/terms`, `/privacy`, `/support`, `/events`, an event page, the booking dialog, `/bookings`, `/account` (Chromium and WebKit).
- Keyboard: event list → event → booking dialog → Escape works; skip link works (Chromium).
- Reflow: fails at 320 px on three pages (F-03).
- Account switch: after logout and a second user's login, 0 of the first user's 8 booking references were shown.
- Stored XSS probe: an event named `<img src=x onerror=alert(1)>` rendered as text; no element injected, no dialog fired.
- Performance (production build, Chromium, cold cache): see F-13. API load test (earlier, at commit `beaec1d`, same machine): 1,161 authenticated searches/s, p95 77 ms, p99 103 ms, 0 errors at 50 concurrent clients; 150 buyers for 50 seats sold exactly 50.

## 10. Coverage and CI

- Backend 95.0 % statements / 84.2 % branches; CI thresholds 92 / 80.
- Frontend 52.1 % statements / 52.3 % branches; CI thresholds 50 / 50. Most uncovered statements: `LandingPage.tsx` (79, 0 %), `AdminDashboard.tsx` (48, 0 %), `App.tsx` (45, 0 %), `AdminEventsPage.tsx` (41, 51 %), `lib/intro.ts` (36, 0 %), `AdminEventFormPage.tsx` (34, 61 %). These are exercised only by the e2e suite.
- CI on `74119d0`: all jobs green. `75fed6a` (performance changes) is not pushed, so it has no CI result yet.

## 11. Submission and AI-disclosure findings

- "My AI Usage" heading present (exact text), but the content is an AI-written draft with placeholders and a stale test count (F-02).
- `prompts/` is empty: no original AI session exports (F-02). This audit did not and must not create substitutes.
- No secrets in git history: scanned every added line in all commits for Brevo, Google, GitHub and private-key patterns and JWTs; none found. `.env` has never been committed.
- First commit (12 Dec 2026 17:02 +0530) cannot be compared with the assessment receipt date, which the auditor does not have: NOT VERIFIED.

## 12. Remaining blockers, in fix order

1. F-01 Docker crash (small code fix + CI start-up check).
2. F-02 Submission deliverables (developer action: exports, screenshots, test report, own AI-usage text).
3. F-03 Reflow at 320–390 px.
4. F-04 Seed email domain.
5. F-05 Configure and verify Google sign-in in a real browser.
6. F-07 Verified sender domain; F-06 alerting on the production host.
7. Low findings as time allows.

## 13. Retest checklist

- [ ] F-01: `docker compose up --build` with no `BREVO_API_KEY` → api healthy, `/api/ready` 200; unit test for empty string; CI job starts the stack.
- [ ] F-02: `prompts/` contains the original exports; screenshots present; `docs/test-report.md` exists and matches a fresh run; README links resolve.
- [ ] F-03: 320, 375, 390 px → `scrollWidth − innerWidth = 0` on `/events`, `/bookings`, `/admin/events` (Chromium and WebKit).
- [ ] F-04: seed emails use a reserved domain; no email to a real domain during seed sign-ins.
- [ ] F-05: real Google popup: first sign-up, return, cancel, link from account page, wrong-origin blocked.
- [ ] F-06/F-07: an alert fires when `/api/ready` fails; mail from the verified domain passes SPF/DKIM/DMARC and lands in the inbox.
- [ ] F-08…F-15: each has a one-line test or CI change described above.
