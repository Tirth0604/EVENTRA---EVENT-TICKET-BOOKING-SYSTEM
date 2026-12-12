/**
 * Idempotent development/demo seed. Re-running it rebuilds the DEMO data (events with codes
 * prefixed by DEMO data set below, demo users, and their bookings) relative to "now", so the demo
 * always has upcoming events. Never runs with NODE_ENV=production.
 *
 * Images: Unsplash photos (Unsplash License — free to use, no attribution required; credited in README).
 */
import argon2 from 'argon2';
import { PrismaClient, type EventCategory } from '@prisma/client';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo accounts in production.');
  process.exit(1);
}

const db = new PrismaClient();
const img = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1600&q=80`;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Returns a Date `days` from now at the given IST hour:minute. */
function at(days: number, hour: number, minute = 0) {
  const d = new Date(Date.now() + days * DAY);
  const ist = new Date(d.getTime() + 5.5 * HOUR);
  ist.setUTCHours(hour, minute, 0, 0);
  return new Date(ist.getTime() - 5.5 * HOUR);
}

type Seed = {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  price: number;
  seats: number;
  image: string;
  description: string;
  soldOut?: boolean;
  remaining?: number;
};

const EVENTS: Seed[] = [
  {
    code: 'NEON-NIGHTS',
    name: 'Neon Nights Music Festival',
    venue: 'Mahalaxmi Racecourse, Mumbai',
    category: 'FESTIVAL',
    startsAt: at(9, 16),
    price: 349900,
    seats: 1200,
    image: img('1533174072545-7a4b6ad7a6c3'),
    description:
      'Two stages, fourteen artists and one very long night. Electronic, indie and live sets that run from golden hour until the city lights take over.',
  },
  {
    code: 'FUTURETECH-AI',
    name: 'FutureTech AI Conference',
    venue: 'BIEC, Bengaluru',
    category: 'CONFERENCE',
    startsAt: at(16, 9, 30),
    price: 499900,
    seats: 800,
    image: img('1540575467063-178a50c2df87'),
    description:
      'A full day of talks and hands-on demos on applied machine learning, AI product design and the infrastructure behind both.',
  },
  {
    code: 'ADI-DESIGN-WK',
    name: 'Ahmedabad Design Week',
    venue: 'NID Campus, Ahmedabad',
    category: 'ART_CULTURE',
    startsAt: at(21, 10),
    price: 79900,
    seats: 400,
    image: img('1460661419201-fd4cecdf8a8b'),
    description:
      'Exhibitions, studio visits and conversations with designers working across textile, craft, product and digital.',
  },
  {
    code: 'MIDNIGHT-COMEDY',
    name: 'Midnight Comedy Club',
    venue: 'The Habitat, Mumbai',
    category: 'COMEDY',
    startsAt: at(4, 23),
    price: 69900,
    seats: 120,
    remaining: 6,
    image: img('1585699324551-f6c309eedeca'),
    description:
      'Late-night stand-up with five comics testing their sharpest new material. Expect it to run long.',
  },
  {
    code: 'CHAMPIONS-FC',
    name: 'Championship Football Experience',
    venue: 'Jawaharlal Nehru Stadium, Delhi',
    category: 'SPORTS',
    startsAt: at(12, 19, 30),
    price: 149900,
    seats: 5000,
    image: img('1540747913346-19e32dc3e97e'),
    description:
      'The season decider under the lights, with pre-match fan zone access and a stadium-wide half-time show.',
  },
  {
    code: 'LENS-WORKSHOP',
    name: 'Creative Photography Workshop',
    venue: 'Bandra Creative Studio, Mumbai',
    category: 'WORKSHOP',
    startsAt: at(6, 11),
    price: 249900,
    seats: 24,
    image: img('1517466787929-bc90951d0974'),
    description:
      'A small-group, hands-on session on light, composition and editing. Bring any camera, including your phone.',
  },
  {
    code: 'CLASSICAL-EVE',
    name: 'Classical Theatre Evening',
    venue: 'Prithvi Theatre, Mumbai',
    category: 'THEATRE',
    startsAt: at(8, 19),
    price: 99900,
    seats: 220,
    image: img('1503095396549-807759245b35'),
    description:
      'An intimate staging of a classic drama in the round, followed by a conversation with the cast.',
  },
  {
    code: 'ARENA-LIVE',
    name: 'Arena Live: Monsoon Tour',
    venue: 'NSCI Dome, Mumbai',
    category: 'CONCERT',
    startsAt: at(14, 20),
    price: 299900,
    seats: 3000,
    image: img('1470229722913-7c0e2dbbafd3'),
    description:
      'A full-production arena show with a new setlist, a 360° stage and an encore you will hear about for weeks.',
  },
  {
    code: 'BLUE-NOTE-JAZZ',
    name: 'Blue Note Jazz Sessions',
    venue: 'Piano Man Jazz Club, Delhi',
    category: 'MUSIC',
    startsAt: at(3, 21),
    price: 119900,
    seats: 80,
    remaining: 4,
    image: img('1415201364774-f6f0bb35f28f'),
    description:
      'A quartet working through standards and originals, with a late set for anyone who stays.',
  },
  {
    code: 'DEVSUMMIT-26',
    name: 'DevSummit: Build at Scale',
    venue: 'HICC, Hyderabad',
    category: 'TECHNOLOGY',
    startsAt: at(25, 9),
    price: 399900,
    seats: 1500,
    image: img('1505373877841-8d25f7d46678'),
    description:
      'Engineering talks on distributed systems, developer experience and running software reliably at scale.',
  },
  {
    code: 'SUNBURN-SHORE',
    name: 'Shoreline Sundowner',
    venue: 'Vagator Beach, Goa',
    category: 'FESTIVAL',
    startsAt: at(30, 15),
    price: 449900,
    seats: 2000,
    image: img('1492684223066-81342ee5ff30'),
    description:
      'Beachfront sets from sunset to sunrise, plus food stalls and an art walk along the shore.',
  },
  {
    code: 'IPL-NIGHT',
    name: 'Cricket Night: City Derby',
    venue: 'Wankhede Stadium, Mumbai',
    category: 'SPORTS',
    startsAt: at(5, 19, 30),
    price: 199900,
    seats: 50,
    soldOut: true,
    image: img('1531415074968-036ba1b575da'),
    description: 'Local rivals, a packed stadium and a 20-over game under floodlights.',
  },
  {
    code: 'HOOPS-FINAL',
    name: '3x3 Streetball Finals',
    venue: 'Koramangala Indoor Stadium, Bengaluru',
    category: 'SPORTS',
    startsAt: at(18, 17),
    price: 49900,
    seats: 600,
    image: img('1546519638-68e109498ffc'),
    description:
      'Fast, loud, half-court basketball finals with a DJ courtside and a dunk contest at the break.',
  },
  {
    code: 'OPEN-MIC',
    name: 'Open Mic Thursdays',
    venue: 'Canvas Laugh Club, Mumbai',
    category: 'COMEDY',
    startsAt: at(2, 20),
    price: 29900,
    seats: 90,
    image: img('1527224857830-43a7acc85260'),
    description: 'New voices, ten-minute sets and a host who keeps it moving.',
  },
  {
    code: 'INDIE-ROOFTOP',
    name: 'Indie Rooftop Sessions',
    venue: 'Hard Rock Cafe, Pune',
    category: 'CONCERT',
    startsAt: at(11, 19),
    price: 89900,
    seats: 300,
    image: img('1514525253161-7a46d19cd819'),
    description: 'Three independent bands, one rooftop and a view over the city.',
  },
  {
    code: 'POTTERY-101',
    name: 'Pottery & Glaze Masterclass',
    venue: 'Clay Studio, Ahmedabad',
    category: 'WORKSHOP',
    startsAt: at(10, 15),
    price: 179900,
    seats: 16,
    remaining: 2,
    image: img('1452860606245-08befc0ff44b'),
    description: 'Learn to centre, throw and glaze. All materials and firing included.',
  },
  {
    code: 'SHAKESPEARE-RE',
    name: 'Shakespeare Reimagined',
    venue: 'NCPA, Mumbai',
    category: 'THEATRE',
    startsAt: at(27, 19, 30),
    price: 149900,
    seats: 500,
    image: img('1507676184212-d03ab07a01bf'),
    description: 'A contemporary staging that moves Macbeth to a corporate boardroom.',
  },
  {
    code: 'STARTUP-MIXER',
    name: 'Founders & Builders Mixer',
    venue: 'T-Hub, Hyderabad',
    category: 'CONFERENCE',
    startsAt: at(7, 18),
    price: 0,
    seats: 250,
    image: img('1475721027785-f74eccf877e2'),
    description: 'A free evening of lightning talks and introductions for early-stage founders.',
  },
  {
    code: 'SYNTHWAVE',
    name: 'Synthwave Warehouse',
    venue: 'Social Offline, Delhi',
    category: 'MUSIC',
    startsAt: at(13, 22),
    price: 159900,
    seats: 450,
    image: img('1566737236500-c8ac43014a67'),
    description: 'Analog synths, laser rigs and a warehouse sound system.',
  },
  {
    code: 'GALLERY-NIGHT',
    name: 'Late Gallery Night',
    venue: 'Kiran Nadar Museum, Delhi',
    category: 'ART_CULTURE',
    startsAt: at(19, 18),
    price: 59900,
    seats: 200,
    image: img('1531243269054-5ebf6f34081e'),
    description: 'After-hours access to the new exhibition with curator-led walkthroughs.',
  },
  {
    code: 'RAVE-REPUBLIC',
    name: 'Rave Republic',
    venue: 'Jio World Garden, Mumbai',
    category: 'FESTIVAL',
    startsAt: at(40, 17),
    price: 549900,
    seats: 4000,
    image: img('1506157786151-b8491531f063'),
    description: 'Six hours of heavy-hitting electronic headliners with a full production show.',
  },
  {
    code: 'SYMPHONY-GALA',
    name: 'Symphony Under the Stars',
    venue: 'Lodhi Garden, Delhi',
    category: 'CONCERT',
    startsAt: at(23, 19),
    price: 249900,
    seats: 700,
    image: img('1429962714451-bb934ecdc4ec'),
    description: 'An open-air orchestral programme of film scores and classical favourites.',
  },
  // Past events (kept for history and admin "past" views)
  {
    code: 'WINTER-FEST-25',
    name: 'Winter Lights Festival',
    venue: 'Jawahar Kala Kendra, Jaipur',
    category: 'FESTIVAL',
    startsAt: at(-12, 18),
    price: 199900,
    seats: 500,
    image: img('1501281668745-f7f57925c3b4'),
    description: 'A festival of light installations and music that has already taken place.',
  },
  {
    code: 'CLOUD-CONF-25',
    name: 'CloudConf India',
    venue: 'Jio Convention Centre, Mumbai',
    category: 'TECHNOLOGY',
    startsAt: at(-30, 9),
    price: 349900,
    seats: 900,
    image: img('1544531586-fde5298cdd40'),
    description: 'Last season’s cloud-infrastructure conference.',
  },
];

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@eventra.dev').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  const userPassword = process.env.SEED_USER_PASSWORD ?? 'User@12345';
  const hash = (p: string) => argon2.hash(p, { type: argon2.argon2id });

  const people = [
    { name: 'Eventra Admin', email: adminEmail, role: 'ADMIN' as const, password: adminPassword },
    {
      name: 'Aarav Mehta',
      email: 'aarav@eventra.dev',
      role: 'USER' as const,
      password: userPassword,
    },
    { name: 'Diya Shah', email: 'diya@eventra.dev', role: 'USER' as const, password: userPassword },
    {
      name: 'Kabir Nair',
      email: 'kabir@eventra.dev',
      role: 'USER' as const,
      password: userPassword,
    },
  ];
  const users = [];
  for (const p of people) {
    users.push(
      await db.user.upsert({
        where: { email: p.email },
        // Demo accounts are provisioned by us, so their addresses count as verified.
        update: {
          name: p.name,
          role: p.role,
          passwordHash: await hash(p.password),
          emailVerifiedAt: new Date(),
        },
        create: {
          name: p.name,
          email: p.email,
          role: p.role,
          passwordHash: await hash(p.password),
          emailVerifiedAt: new Date(),
        },
      }),
    );
  }
  const customers = users.slice(1);

  // Rebuild demo events and their bookings so seat counts stay internally consistent.
  const codes = EVENTS.map((e) => e.code);
  const existing = await db.event.findMany({
    where: { eventCode: { in: codes } },
    select: { id: true },
  });
  await db.booking.deleteMany({ where: { eventId: { in: existing.map((e) => e.id) } } });
  await db.event.deleteMany({ where: { eventCode: { in: codes } } });

  let refSeq = 0;
  const ref = () => `EVN-DEMO${String(++refSeq).padStart(4, '0')}`;

  for (const [i, s] of EVENTS.entries()) {
    const event = await db.event.create({
      data: {
        // Demo data lists "Place, City"; store the two separately.
        eventCode: s.code,
        name: s.name,
        venue: s.venue.slice(0, s.venue.lastIndexOf(',')).trim(),
        city: s.venue.slice(s.venue.lastIndexOf(',') + 1).trim(),
        category: s.category,
        startsAt: s.startsAt,
        ticketPrice: s.price,
        totalSeats: s.seats,
        seatsAvailable: s.seats,
        imageUrl: s.image,
        description: s.description,
      },
    });
    // Demo bookings: a few confirmed + one cancelled per event, plus fill sold-out / low-availability events.
    const plan: { user: number; tickets: number; cancel?: boolean }[] = [
      { user: i % 3, tickets: 2 },
      { user: (i + 1) % 3, tickets: 1 },
      { user: (i + 2) % 3, tickets: 3, cancel: i % 4 === 0 },
    ];
    let sold = plan.filter((p) => !p.cancel).reduce((n, p) => n + p.tickets, 0);
    const target = s.soldOut ? s.seats : s.remaining !== undefined ? s.seats - s.remaining : sold;
    while (sold < target) {
      const t = Math.min(4, target - sold);
      plan.push({ user: plan.length % 3, tickets: t });
      sold += t;
    }
    for (const [k, p] of plan.entries()) {
      const bookedAt = new Date(Math.min(Date.now(), s.startsAt.getTime()) - (k + 1) * 9 * HOUR);
      await db.booking.create({
        data: {
          bookingReference: ref(),
          userId: customers[p.user]!.id,
          eventId: event.id,
          tickets: p.tickets,
          unitTicketPrice: s.price,
          totalPrice: BigInt(s.price * p.tickets),
          bookedAt,
          status: p.cancel ? 'CANCELLED' : 'CONFIRMED',
          cancelledAt: p.cancel ? new Date(bookedAt.getTime() + HOUR) : null,
        },
      });
    }
    await db.event.update({ where: { id: event.id }, data: { seatsAvailable: s.seats - sold } });
  }

  console.log(`Seeded ${EVENTS.length} events and ${users.length} demo accounts.`);
  console.log(`  Admin: ${adminEmail} (password from SEED_ADMIN_PASSWORD)`);
  console.log(
    `  Users: ${customers.map((c) => c.email).join(', ')} (password from SEED_USER_PASSWORD)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
