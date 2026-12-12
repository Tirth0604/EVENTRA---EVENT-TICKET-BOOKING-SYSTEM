# Eventra — Architecture & Implementation Decisions

## Overview
Eventra is a modular monolith:

```
frontend (React + Vite)  ──/api──▶  backend (Express 5, TypeScript)  ──Prisma──▶  PostgreSQL
```

Backend request lifecycle:

```
Client → Router → authenticate → authorize(role) → validate(Zod) → controller → service → Prisma / SQL → PostgreSQL
                                                                                        ↘ centralized error middleware
```

| Layer | Location | Responsibility |
|---|---|---|
| Routes | `backend/src/modules/*/routes.ts` | Endpoint wiring, middleware order |
| Middleware | `backend/src/middleware` | Auth, role guard, Zod validation, errors |
| Controllers | `backend/src/modules/*/controller.ts` | HTTP ↔ service mapping only |
| Services | `backend/src/modules/*/service.ts` | Business rules, transactions |
| Schemas | `backend/src/modules/*/schemas.ts` | Accepted inputs (strict, no mass-assignment) |
| Data | Prisma Client + parameterised raw SQL for atomic inventory statements |

## Key decisions

1. **Money** — integer **paise** everywhere in the DB and API (`ticketPrice: 49900` = ₹499.00).
   Search price filters (`minPrice`, `maxPrice`) are also paise. The UI formats with `Intl.NumberFormat('en-IN', { currency: 'INR' })`.
2. **Time** — all timestamps are `timestamptz` (UTC). Services receive an injectable `Clock`, so the
   "event has started" boundary is tested deterministically. An event is bookable/cancellable only while
   `startsAt > now` (at exactly `startsAt` it is no longer bookable).
3. **Atomic booking** — one SQL statement (data-modifying CTE): a conditional
   `UPDATE events SET seats_available = seats_available - n WHERE … AND seats_available >= n AND starts_at > now AND deleted_at IS NULL`
   feeds the `INSERT INTO bookings`. A single statement is a transaction: either both happen or neither.
   PostgreSQL's row lock + re-check under READ COMMITTED means concurrent requests can never oversell
   and there is no read-then-write race.
4. **Atomic cancellation** — one statement: `UPDATE bookings … WHERE status='CONFIRMED' AND owner AND event not started`
   then `UPDATE events SET seats_available = seats_available + tickets` from the returned row. A second concurrent cancel
   re-checks `status` after the first commits and matches zero rows, so seats are restored once.
   Lock order is always booking → event (booking creation only locks the event row), so no deadlock cycle exists.
5. **Event codes** — trimmed + upper-cased before storage; uniqueness enforced by a DB unique index
   (plus a CHECK that the stored value is normalised). Codes stay reserved after soft deletion.
6. **Deletion policy** — events with **confirmed** bookings cannot be deleted (409 `EVENT_HAS_ACTIVE_BOOKINGS`).
   Otherwise the event is **soft-deleted** (`deletedAt`), keeping cancelled booking history intact.
7. **Inventory** — `PUT /api/events/:id` cannot change seats. Seats only grow through
   `POST /api/events/:id/add-seats`, which increments `totalSeats` and `seatsAvailable` in one statement,
   capped at 1,000,000 seats per event (prevents int overflow).
8. **Rescheduling** — events may be rescheduled to any future time. Moving an event with confirmed
   bookings into the past is rejected (409 `RESCHEDULE_NOT_ALLOWED`). New events must start in the future.
9. **Auth** — Argon2id hashes; HS256 JWT (2h). The token is returned in the body (for API clients) **and**
   set as an `HttpOnly; SameSite=Strict` cookie for the browser. Cookie-authenticated state-changing requests
   must carry the `X-Requested-With: eventra` header (CSRF defence: cross-site forms cannot set it and CORS is restricted).
   The server re-loads the user on each request so the DB role — never the token claim or client — is authoritative.
10. **Ownership** — another user's booking returns 404 `BOOKING_NOT_FOUND` (does not reveal existence).
11. **Limits** — 1–20 tickets per booking; ticket price 0–₹1,00,000; 1–1,000,000 seats.
