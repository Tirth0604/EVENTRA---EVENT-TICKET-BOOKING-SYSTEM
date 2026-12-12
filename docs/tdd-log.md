# TDD log

Real `vitest` outcomes recorded at each RED / GREEN step (copied from the terminal at the time of the commit).

| Cycle | Phase | Command | Result |
|---|---|---|---|
| Registration | RED | `vitest run tests/integration/auth.register.test.ts` | 14 failed / 0 passed — `expected 404 to be 201` (route missing) |
| Registration | GREEN | `vitest run` | 17 passed / 0 failed |
| Login / JWT / roles | RED | `vitest run tests/integration/auth.login.test.ts tests/unit` | login suite 12 failed (404, route missing); authorize suite fails to import `src/middleware/auth.js` |
| Login / JWT / roles | GREEN | `vitest run` | 34 passed (one fix to the test harness: mini app lacked cookie-parser) |
| Event creation | RED | `vitest run tests/integration/events.create.test.ts` | 23 failed / 0 passed (404, route missing) |
| Event creation | GREEN | `vitest run` | 57 passed / 0 failed |
| Event retrieval & search | RED | `vitest run tests/integration/events.query.test.ts` | 25 failed / 0 passed (no GET routes yet) |
| Event retrieval & search | GREEN | `vitest run` | 82 passed / 0 failed |
| Booking + concurrency | RED | `vitest run tests/integration/bookings.create.test.ts tests/concurrency` | 22 failed / 0 passed (book route missing) |
| Booking + concurrency | GREEN | `vitest run` | 104 passed / 0 failed (incl. 50-way race: 10 ok / 40 rejected / 0 seats) |
| My bookings + cancellation | RED | `vitest run tests/integration/bookings.manage.test.ts tests/concurrency/cancellation.concurrency.test.ts` | 14 failed / 1 passed (the interleaved-invariant test passes vacuously while cancel is 404) |
| My bookings + cancellation | GREEN | `vitest run` | 119 passed / 0 failed (10 concurrent cancels → 1 ok, 9 rejected, seats restored once) |
| Update / delete / add-seats / admin stats | RED | `vitest run tests/integration/events.admin.test.ts` | 29 failed / 0 passed |
| Update / delete / add-seats / admin stats | GREEN | `vitest run` | 148 passed / 0 failed |
