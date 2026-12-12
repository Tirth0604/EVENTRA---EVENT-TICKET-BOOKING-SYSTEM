// Load test against a running API (never production): read throughput plus a booking race.
//   API=http://localhost:4100 ADMIN_EMAIL=... ADMIN_PASSWORD=... [USER_EMAIL=... USER_PASSWORD=...] node scripts/load-test.mjs
// Phase 1: CONCURRENCY clients search events for DURATION seconds; reports req/s and latency percentiles.
// Phase 2: BUYERS users each try to book 1 ticket of an event with SEATS seats, all at once;
//          checks exactly SEATS succeed, the rest get 409, and nothing returns 5xx.
const API = process.env.API ?? 'http://localhost:4100';
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 50);
const DURATION = Number(process.env.DURATION ?? 15);
const SEATS = Number(process.env.SEATS ?? 50);
const BUYERS = Number(process.env.BUYERS ?? 150);
const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'eventra' };

async function call(path, { method = 'GET', body, token, extra = {} } = {}) {
  const res = await fetch(API + '/api' + path, {
    method,
    headers: { ...headers, ...extra, ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
const login = async (email, password) => {
  const r = await call('/auth/login', { method: 'POST', body: { email, password } });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.json)}`);
  return r.json.data.token;
};

// ---- phase 1: reads (search needs a signed-in user)
const reader = await login(process.env.USER_EMAIL ?? process.env.ADMIN_EMAIL, process.env.USER_PASSWORD ?? process.env.ADMIN_PASSWORD);
const latencies = [];
let errors = 0;
const until = Date.now() + DURATION * 1000;
const searches = ['', 'q=night', 'city=Mumbai', 'category=MUSIC', 'available=true&sortBy=ticketPrice&sortOrder=asc'];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async (_, i) => {
    for (let n = i; Date.now() < until; n++) {
      const t = performance.now();
      const r = await fetch(`${API}/api/events/search?${searches[n % searches.length]}`, {
        headers: { Authorization: `Bearer ${reader}` },
      }).catch(() => null);
      latencies.push(performance.now() - t);
      if (!r || r.status !== 200) errors++; // anything but 200 is a failed read
      await r?.arrayBuffer();
    }
  }),
);
latencies.sort((a, b) => a - b);
console.log(
  `reads: ${latencies.length} requests in ${DURATION}s = ${(latencies.length / DURATION).toFixed(0)} req/s, ` +
    `p50 ${pct(latencies, 50).toFixed(0)}ms p95 ${pct(latencies, 95).toFixed(0)}ms p99 ${pct(latencies, 99).toFixed(0)}ms, ` +
    `${errors} non-200 (concurrency ${CONCURRENCY})`,
);

// ---- phase 2: booking race
const admin = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
const code = `LOAD-${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
const ev = await call('/events', {
  method: 'POST', token: admin,
  body: { eventCode: code, name: 'Load test event', venue: 'Test Hall', city: 'Pune', category: 'MUSIC',
    startsAt: new Date(Date.now() + 7 * 86400_000).toISOString(), ticketPrice: 50000, totalSeats: SEATS },
});
if (ev.status !== 201) throw new Error(`create event: ${ev.status} ${JSON.stringify(ev.json)}`);
const eventId = ev.json.data.event.id;

const password = 'LoadTest123';
const tokens = [];
for (let i = 0; i < BUYERS; i += 10) {
  // register + log in in batches of 10 (password hashing is deliberately slow)
  tokens.push(...(await Promise.all(Array.from({ length: Math.min(10, BUYERS - i) }, async (_, j) => {
    const email = `load-${code.toLowerCase()}-${i + j}@example.test`;
    const r = await call('/auth/register', { method: 'POST', body: { name: `Load ${i + j}`, email, password } });
    if (r.status !== 201) throw new Error(`register: ${r.status} ${JSON.stringify(r.json)}`);
    return login(email, password);
  }))));
}

const t0 = performance.now();
const results = await Promise.all(tokens.map((token, i) =>
  call(`/events/${eventId}/book`, { method: 'POST', token, body: { tickets: 1, expectedUnitPrice: 50000 }, extra: { 'Idempotency-Key': `load-${i}-${code}` } }),
));
const took = performance.now() - t0;
const by = results.reduce((m, r) => ((m[r.status] = (m[r.status] ?? 0) + 1), m), {});
const after = await call(`/events/${eventId}`, { token: admin });
const ok = by[201] === SEATS && (by[409] ?? 0) === BUYERS - SEATS && after.json.data.event.seatsAvailable === 0;
console.log(`booking race: ${BUYERS} buyers for ${SEATS} seats in ${took.toFixed(0)}ms -> statuses ${JSON.stringify(by)}, seats left ${after.json.data.event.seatsAvailable}: ${ok ? 'PASS' : 'FAIL'}`);
process.exit(ok && errors === 0 ? 0 : 1);
