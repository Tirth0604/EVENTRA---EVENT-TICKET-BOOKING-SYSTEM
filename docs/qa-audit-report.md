# EVENTRA: QA, security and accessibility audit

Audit date: 13 December 2026 (IST). Auditor: Claude Code (Claude Opus 5.5), acting as an independent tester.
No defects were fixed during this audit; every finding below is recorded with reproduction steps for a later fix.

> **Independence caveat.** The same AI assistant wrote most of this codebase earlier in the same session. The checks
> below were run fresh against the current commit, but a separate human review is still advisable.

## Executive summary (after round 2)

| Area | Status | Decisive reasons |
|---|---|---|
| Assessment: mandatory functionality | **PASS** | All 11 mandatory endpoints behave as specified (147 API checks in round 1; 274 backend tests; real PostgreSQL concurrency tests); booking and admin journeys pass in real browsers (round 2) |
| Assessment: mandatory submission deliverables | **FAIL** | `prompts/` empty, `docs/screenshots/` empty, `docs/test-report.md` missing, "My AI Usage" still an unedited AI draft (F-02). Only the developer can supply these |
| Extended features | **PASS with gaps** | Real-inbox email verified for 8 of 9 types (round 2); the welcome email was accepted by Brevo but never appeared (F-19). Google sign-in **BLOCKED**: no client ID or test account (F-05) |
| Production readiness | **NOT READY** | Google sign-in unverified (F-05); no alerting configured (F-06); sender is a `@gmail.com` address that Brevo rewrites (F-07); Brevo click tracking routes reset and verification tokens through a third-party redirector (F-16); welcome email not delivered (F-19); no HTTPS production deployment exists to test. Mocked tests and Brevo accepting requests are not treated as proof |

Findings in total: **0 Critical, 2 High, 11 Medium, 14 Low** (round 1 + round 2). Fixed so far: F-01, F-03, F-04, F-15, F-17, F-18, F-20, F-21, F-22, F-23, F-24, F-25.

## Fix status

| Finding | Status | Regression test | Retest evidence |
|---|---|---|---|
| F-01 Docker crash on empty `BREVO_API_KEY` | **Fixed** (round 1) | `env.test.ts` | compose stack healthy without a key; CI job "Docker stack builds and starts" green on `1fa0832` |
| F-15 CI never started the containers | **Fixed** | CI runs `docker compose up --wait` + `/api/ready` | CI run 49097876480: success |
| F-03 Horizontal scrolling at 320–390 px | **Fixed** (round 1) | e2e `narrow phones` | 0 px overflow on six pages |
| F-04 Demo accounts on `eventra.dev` | **Fixed** (round 1) | `seed.test.ts` | seed creates `@example.com` accounts |
| F-17 One event-change email per booking | **Fixed** | `events.production.test.ts` "one email per person" | RED: a user with 8 bookings got 8 emails; GREEN: live Brevo run, one email listing both of a user's bookings, read in the inbox |
| F-18 Quick second filter dropped the first (and controlled inputs lagged) | **Fixed** | e2e `filters chosen one right after another` (desktop and phone sheet) | RED 3/3 and 10/10 in a loop; GREEN 0/10, 6/6 repeated runs. Root cause: URL updates went through a React transition; `flushSync` was silently ignored because `RouterProvider` came from `react-router` instead of `react-router/dom` |
| F-20 Event-change email copy ("…for you: You can cancel") | **Fixed** | same backend test checks the HTML sentence | inbox copy reads "…don't work for you, you can cancel…" |
| F-21 During the intro, Tab focused header controls hidden under the overlay | **Fixed** | e2e `intro: the first Tab reaches "Skip intro"` | RED: 8 Tab stops all hidden; GREEN: first Tab = Skip intro (page behind is `inert`) |
| F-22 Dialogs returned focus to `<body>` | **Fixed** | e2e `dialogs return focus to the control that opened them` | booking dialog and cancel dialog both return focus to their opener |
| F-23 Layout shift on page load | **Fixed** (completed in round 3) | e2e `pages do not shift layout` (six pages, three cold loads each) | landing: font swap → fonts preloaded; other pages: footer jump → main area one screen tall; production CLS ≤ 0.0008 everywhere |
| F-24 Contrast | **Fixed** (completed in round 3) | e2e contrast tests in both themes | 52/52 axe scans clean (incl. dark danger buttons, cancelled tickets, notice) |
| F-25 Hero copy "See exactly how many seats are left" | **Fixed** | n/a (copy) | now "See how many seats are left" |

Suites after round-2 fixes: backend **274 passed** (95.07 % statements, 84.59 % branches); frontend **78 passed**; e2e Chromium + WebKit (iPhone 13) **36 passed, 8 skipped** (desktop-only checks on the phone profile), 0 failed; lint and typecheck clean.

## Round 3: making F-20, F-22, F-23, F-24 and F-25 complete

CI failed after round 2 (run on `b9d655b`, Playwright job): the layout-shift test measured **0.105** on the landing page.
Cause: CI ran e2e against the Vite dev server, where the production-only font preload does not exist. Each fix was
then re-checked everywhere it applies, not only where it was first found.

| Fix | Wider check | Result before → after |
|---|---|---|
| F-22 focus return | 15 dialogs and menus: booking dialog (Escape, Close), cancel dialog on My bookings (Keep, Escape) and booking detail, account menu, phone filter sheet (Escape, "Show N events"), phone navigation menu, admin Add seats and Delete (list and form), admin unsaved-changes guard | 15/15 return focus to their opener (no change needed) |
| F-23 layout shift | 8 pages × 3 cold loads, dev server and production build; slow 4G + 4× CPU phone loads | **Not complete:** production `/login` and `/register` up to 0.30, `/events` 0.16, `/terms` 0.13 (the footer jumped when lazily loaded page content arrived). **After:** main area at least one screen tall, so the footer starts below the fold → production CLS ≤ 0.0008 on every page; slow 4G 0.0000. E2E now runs against the production build (`vite build` + `preview`), locally and in CI |
| F-24 contrast | axe WCAG 2.1 AA on 26 pages, states and dialogs × 2 themes (52 scans), including admin pages, 403/404, booking success, cancelled bookings, the ignored-filter notice, open dialogs | **5 more failures:** dark-theme danger buttons (white on `#f08a80`, 2.42:1) on booking detail and in the cancel dialog; cancelled tickets drawn at 75 % opacity; "Clear filters" in the ignored-filter notice (4.42:1). **After:** a theme-aware on-danger text colour (`--bad-ink`), no opacity on cancelled tickets (badge + strikethrough remain), notice text in the normal ink → 52/52 scans clean |
| F-20 / F-25 copy | sweep of all frontend copy and email templates for "exactly", "instant(ly)", "real-time", "live seat/count/availability", "guaranteed", "attended", "pick your seat(s)", "seat map", payment claims | no remaining hits (one code comment only) |

Regression tests added: six-page layout-shift test (three cold loads each); contrast in both themes across the notice, a booking, the danger buttons, the cancel dialog and a cancelled ticket.
Known and accepted: the landing page still shifts (0.146) **on the Vite dev server only**, where fonts are not preloaded; users only ever get the production build.

Suites after round 3: frontend 78 passed; e2e Chromium + WebKit (iPhone 13) **37 passed, 9 skipped**, 0 failed; lint and typecheck clean. Backend unchanged since round 2 (274 passed).

## Round 2 (13 Dec 2026): journeys, real inbox, design, keyboard, boundaries

Base commit `1fa0832`; fixes added after. Two isolated stacks, production mode with `LOCAL_PREVIEW`:
- **Stack A** (no email provider): API :4100, web :4174, database `eventra_e2e` (seeded with `@example.com` demo users).
- **Stack B** (Brevo key from the developer's `.env`): API :4102, web :4175, database `eventra_audit_mail`. Test addresses: `+alias` addresses on the developer's second Gmail account (`<owner-gmail-2>`), the Gmail account connected to this session and authorised by its owner for this audit.

### R2.1 Registration → email verification → login (stack B, real browser, real inbox)

| Step | Evidence | Result |
|---|---|---|
| Register through `/register` | redirected to `/events`; account page shows "Confirm your email address" | PASS |
| Welcome email (contains a confirmation link) | outbox `welcome SENT` at 15:59:07 IST; **not found in the inbox** after 25 minutes (searched by recipient and subject "Welcome to Eventra") | **FAIL (F-19)** |
| "Send a new link" on the account page | UI: "A new link is on its way"; email "Confirm your Eventra email address" in Inbox (Updates) within 1 s | PASS |
| Click the email's button (Brevo-tracked link) | redirected to `http://localhost:4175/verify-email`; account shows confirmed after login | PASS |
| Click the same link again | "This confirmation link is invalid or has expired" | PASS (single use) |
| Log in afterwards | no "not confirmed" prompt | PASS |

### R2.2 Password reset (stack B, real inbox)

Forgot-password form → "Check your inbox" → reset email in Inbox within 1 s ("works once and expires in 30 minutes") → button opens `/reset-password` → new password set → redirected to `/login` → old password refused, new password signs in → reusing the link: "This reset link is invalid or has expired". A "password changed" email also arrived. **PASS.**

### R2.3 Delivered email content (stack B, Gmail)

| Email | Arrived | Content checks |
|---|---|---|
| Sign-in alert | Inbox, within seconds | time with IST, device string shown as text, "If this wasn't you" link |
| Confirm email address | Inbox (Updates) | single-use, 24 h validity stated |
| Reset password | Inbox | single-use, 30 min validity stated |
| Password changed | Inbox | sessions signed out stated |
| Booking confirmed (×3) | Inbox (Updates) | event, full date with year and IST, venue + city, ticket count, total (₹2,398), reference, cancellation rule, no-payment line, link to the booking |
| Booking cancelled | Inbox (Updates) | reference, seats released, no-payment line |
| Event details changed | Inbox (Updates) | new time with IST, new venue; a venue containing `<b>&</b> "Hall"` arrived HTML-escaped (`&lt;b&gt;&amp;…`) |
| Welcome | **not found** | F-19 |

- **Sender identity:** every email shows `<sender>@<account-id>.brevosend.com`, not `<owner-gmail-1>`: Brevo rewrites an unauthenticated `@gmail.com` sender (evidence for F-07).
- **Spam placement:** all found messages were in Inbox (Primary or Updates). The Gmail connector cannot search spam or messages it classifies as suspicious, so spam placement of the missing welcome email is **NOT TESTED**.
- **Mobile rendering:** **NOT TESTED** (no phone available to the auditor); HTML is a single 520 px max-width table with inline styles.
- **Link origin:** plain-text links point at the app origin; HTML buttons go through Brevo's click tracker (F-16).
- **Collateral (auditor's error):** rescheduling a seeded event during this test sent 21 event-change emails through Brevo to `@example.com` demo addresses (reserved domain; nobody receives them, but they may count as bounces in Brevo). Later email tests used an event booked only by the test alias.

### R2.4 Browser journeys (stack A)

| Journey | Chromium | WebKit |
|---|---|---|
| Filters chosen in the UI are written to the URL | PASS | PASS |
| Reload keeps filters and the same results | PASS | PASS |
| Open an event, Back returns to the same filtered list; Forward returns to the event | PASS | PASS |
| Malformed URL (`2027-02-30`, `minPrice=abc`, `sort=evil`): notice, then Clear filters | PASS | PASS |
| Quick second filter keeps the first | FAIL → fixed (F-18) | FAIL → fixed (F-18) |
| Session revoked server-side while browsing → sent to `/login` | PASS | PASS |
| USER opens `/admin/events/new` → `/403` "Staff only" with a link back | PASS | PASS |
| Admin: create (city "pune" stored as "Pune") → edit price → add seats → history shows Created / Ticket price ₹500 → ₹650 / Seats added → delete | PASS | not run |
| Book 2 tickets → success page → cancel from booking detail → success URL now shows "Booking cancelled", no calendar button | PASS (stack B) | not run |
| Full e2e suite (22 tests per engine) | 22 passed | 14 passed, 8 skipped (desktop-only) |

### R2.5 Design and the intro

- **Tokens** light: canvas `#ece4d6`, surface `#f6f1e8`, ink `#1a1714`, forest green `#2e5e4e`; dark: canvas `#151311`, ink `#ece4d6`, green `#86c0a6`. No grayscale filters and no purple tones anywhere on the scrolled landing page in either theme (computed-colour scan of every element).
- **Visual review of screenshots** (landing full page in both themes, intro frames at 150–3200 ms): ticket mark with orbit ring (500 ms) → wordmark slides out (1300 ms) → header and headline reveal while tickets assemble (2300 ms) → ticket fan with the LIVE stamp and floating cards. Matches the requested beige / black / forest-green identity.
- **Intro behaviour:** Escape and Skip both end it and set the seen flag; no replay on reload or route change; reduced motion shows content immediately; pointer parallax changes hero transforms; natural run ≈ 2.3 s. Keyboard focus problem F-21 (fixed). Layout shift F-23 (fixed). While the intro plays, pointer clicks land on the overlay (by design; Skip and Escape are available).
- **axe WCAG 2.1 AA:** 0 violations on landing, `/events`, `/bookings`, `/account` in light; same in dark except `/bookings` (F-24, fixed).

### R2.6 Keyboard-only

| Check | Result |
|---|---|
| Login focuses Email on load; sign-in with Tab / type / Enter | PASS |
| Visible focus on the first 40 Tab stops of `/events` (card links draw a 2 px green ring on `::after`) | PASS |
| Date filter typed with the keyboard | PASS |
| Pagination: Next page with Enter | PASS |
| Ticket quantity with ArrowUp and the "Add one ticket" button | PASS |
| Focus trapped in the booking dialog (15 Tabs) | PASS |
| Focus returned to the opener after closing a dialog | FAIL → fixed (F-22) |
| Confirm a booking with Enter; cancel dialog opens on "Keep booking"; cancel with Enter | PASS |
| Admin date and time inputs accept keyboard entry; account menu opens with Enter | PASS |
| Skip link from a fresh load (Chromium) | PASS (round 1) |

### R2.7 Live boundaries (stack A, real PostgreSQL, real clock)

| Check | Observed | Status |
|---|---|---|
| Cancel 3 s before start | 200 CANCELLED | PASS |
| Cancel 0.2 s after start | 409 `CANCELLATION_NOT_ALLOWED`, seats unchanged | PASS |
| Reschedule later with a confirmed booking | 200, booking still CONFIRMED, 1 notification queued | PASS |
| Reschedule into the past with a confirmed booking | 409 `RESCHEDULE_NOT_ALLOWED` | PASS |
| Cancel after a reschedule (new time ahead) | 200 | PASS |
| Reschedule earlier, then cancel after the new start | 409 (the new time applies) | PASS |
| Move an event with **no** bookings into the past | 200 (allowed; creation rejects past times) | observation (F-26, Low) |
| Three events with the same start time: order over 5 requests | identical every time (tie-breaker: id, so not alphabetical) | PASS |
| Same three, pages of 1 | each exactly once | PASS |
| Date-only range `2027-05-10` | includes 00:00 and 23:59 IST that day; excludes 23:59 the day before and 00:00 the day after | PASS |
| Timestamp range equal to a start time | inclusive | PASS |
| Price limits (paise) | min = price and max = price include; max = price − 1 and min = price + 1 exclude | PASS |
| Event page left open across the start time | "Review booking" disappears and "already started" shows, without reload | PASS |

### R2.8 New findings (round 2)

**Medium**
- **F-16 Brevo click and open tracking on security emails.** Every HTML link is rewritten to `…sendibt*.com/tr/cl/…` and a tracking pixel is added. Reset and verification tokens therefore pass through a third-party redirector, and the button no longer shows the app's address. Not fixable in code through the API call used; **developer action:** turn off click and open tracking for transactional email in Brevo, or move to a provider/account setting that allows it per message. Retest: HTML `href` starts with the app origin.
- **F-17 One event-change email per booking.** Fixed (see Fix status).
- **F-18 Quick second filter dropped the first.** Fixed (see Fix status). The same pattern in the admin events search was fixed too.
- **F-19 Welcome email accepted but not delivered.** Brevo accepted it (outbox SENT, first attempt) at the same second as a sign-in alert that arrived; it never appeared in the inbox. Every other type arrived within seconds. Not yet explained: the auditor cannot see Brevo's delivery log or the spam folder. **Developer action:** check Brevo → Transactional → Logs for "Welcome to Eventra" to `<test-alias>@gmail.com` and the Gmail spam folder. Retest: register a new alias and confirm the welcome email arrives.
- **F-21 Focus hidden under the intro overlay.** Fixed.
- **F-22 Dialog focus not restored.** Fixed.

**Low**
- **F-20** Event-change copy glitch. Fixed.
- **F-23** Layout shift from the font swap. Fixed.
- **F-24** Dark-theme contrast on the ticket stub. Fixed.
- **F-25** Hero copy overstated seat-count accuracy. Fixed.
- **F-26** An event without bookings can be moved into the past through edit, although creation rejects past times. Decide whether that is intended; if not, validate `startsAt > now` on update too.
- **F-27** Events with equal start times are ordered by internal id, not by name. Deterministic, but not intuitive; add `name` before `id` as a tie-breaker if desired.

### R2.9 Google sign-in

**BLOCKED.** No `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` is configured and no authorised Google test account was provided. Only the mocked verifier tests (real `google-auth-library` with a locally generated RSA key) have run. Not tested: first sign-up, returning sign-in, linking from the account page, popup cancellation, unavailable provider, wrong origin, replay.

### R2.10 Not tested in round 2 (and why)

- Mobile email rendering and real iOS Safari: no phone available to the auditor.
- Screen reader: none available; axe and keyboard checks are not a substitute.
- Firefox locally: crashes on `about:blank` on this machine (passes in CI).
- Spam placement of the missing welcome email: the Gmail connector cannot search spam.
- Email-provider outage from the user's point of view: observed only at the outbox level (round 1: three rejected attempts while the IP was blocked, then sent on retry; the triggering requests succeeded).

## Round 1 (detail)

Sections 1–13 below record round 1 at commit `75fed6a`. Statuses there are as found at the time; see Fix status above for what changed since.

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
