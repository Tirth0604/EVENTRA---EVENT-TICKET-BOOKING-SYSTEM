import { useRef } from 'react';
import { Link } from 'react-router';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react';
import { Armchair, BadgeIndianRupee, CalendarX2, Search, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Poster } from '@/components/events/Poster';
import { useSession } from '@/features/auth/session';
import type { Category } from '@/types/api';

const u = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=75`;

/** Promotional artwork only — real inventory is fetched after sign-in. */
const HERO_TICKETS = [
  { img: u('1470229722913-7c0e2dbbafd3'), title: 'Arena nights', line: 'Concerts', code: 'ADMIT ONE', rot: -11, x: -120, y: 34 },
  { img: u('1540747913346-19e32dc3e97e'), title: 'Matchday', line: 'Sports', code: 'GATE 4', rot: 7, x: 120, y: 54 },
  { img: u('1503095396549-807759245b35'), title: 'Curtain up', line: 'Theatre', code: 'ROW F', rot: -2, x: 0, y: 0 },
];

const CATEGORIES: { cat: Category; label: string; img: string }[] = [
  { cat: 'CONCERT', label: 'Concerts', img: u('1514525253161-7a46d19cd819') },
  { cat: 'CONFERENCE', label: 'Conferences', img: u('1540575467063-178a50c2df87') },
  { cat: 'SPORTS', label: 'Sports', img: u('1531415074968-036ba1b575da') },
  { cat: 'THEATRE', label: 'Theatre', img: u('1507676184212-d03ab07a01bf') },
  { cat: 'FESTIVAL', label: 'Festivals', img: u('1533174072545-7a4b6ad7a6c3') },
  { cat: 'WORKSHOP', label: 'Workshops', img: u('1517466787929-bc90951d0974') },
];

const HEADLINE = ['Life', 'happens', 'live.'];

export default function LandingPage() {
  const { user } = useSession();
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 18 });
  const sy = useSpring(py, { stiffness: 120, damping: 18 });

  function onPointerMove(e: React.PointerEvent) {
    if (reduce || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  }

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden" onPointerMove={onPointerMove} onPointerLeave={() => { px.set(0); py.set(0); }}>
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[640px] rounded-full bg-pink/25 blur-[140px]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-60 left-1/4 size-[520px] rounded-full bg-sun/10 blur-[140px]" />

        <div className="relative mx-auto grid max-w-[1400px] items-center gap-10 px-5 pb-20 pt-12 sm:px-8 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1.15fr_1fr] lg:pb-12">
          <div>
            <h1 className="font-display text-[clamp(5rem,15vw,12.5rem)] font-black uppercase leading-[0.8] tracking-[-0.02em]">
              {HEADLINE.map((word, i) => (
                <span key={word} className="block overflow-hidden pb-[0.04em]">
                  <motion.span
                    className={i === 2 ? 'block text-pink' : 'block'}
                    initial={reduce ? false : { y: '105%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </h1>
            <motion.p
              className="mt-8 max-w-[34ch] text-lg leading-relaxed text-muted sm:text-xl"
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.6 }}
            >
              Discover extraordinary experiences, unforgettable moments and your next favourite event. See exactly how many seats are left, then book in seconds.
            </motion.p>
            <motion.div
              className="mt-10 flex flex-wrap gap-3"
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
            >
              <Button asChild size="lg">
                <Link to="/events">Explore events</Link>
              </Button>
              {user ? (
                <Button asChild size="lg" variant="outline">
                  <Link to="/bookings">View my bookings</Link>
                </Button>
              ) : (
                <Button asChild size="lg" variant="outline">
                  <Link to="/register">Create a free account</Link>
                </Button>
              )}
            </motion.div>
          </div>

          <div ref={stage} className="relative mx-auto h-[440px] w-full max-w-[520px] sm:h-[520px]" aria-hidden>
            {HERO_TICKETS.map((t, i) => (
              <HeroTicket key={t.title} t={t} i={i} sx={sx} sy={sy} reduce={!!reduce} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Categories ---------- */}
      <section aria-labelledby="cat-h" className="mx-auto max-w-[1400px] px-5 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 id="cat-h" className="text-[clamp(2.5rem,5vw,4rem)] uppercase">Pick your kind of night</h2>
          <Link to="/events" className="font-semibold text-pink underline-offset-4 hover:underline">See every event</Link>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.map((c, i) => (
            <motion.li
              key={c.cat}
              initial={reduce ? false : { opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.05, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link to={`/events?category=${c.cat}`} className="group relative block aspect-[3/4] overflow-hidden rounded-[22px]">
                <Poster src={c.img} alt="" code={c.cat} category={c.cat} width={400} className="absolute inset-0" imgClassName="transition-transform duration-700 ease-[var(--ease-stage)] group-hover:scale-110" />
                <span className="absolute inset-0 bg-gradient-to-t from-night via-night/20 to-transparent" />
                <span className="absolute inset-x-4 bottom-4 font-display text-3xl font-black uppercase leading-none transition-transform duration-300 group-hover:-translate-y-1">
                  {c.label}
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </section>

      {/* ---------- How booking works (a real sequence) ---------- */}
      <section aria-labelledby="how-h" className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <h2 id="how-h" className="max-w-[14ch] text-[clamp(2.5rem,5vw,4rem)] uppercase">From scroll to seat in three steps</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { icon: Search, t: 'Find it', b: 'Search by name or venue and filter by date, price and category. Results update as you type.' },
            { icon: Armchair, t: 'Pick your seats', b: 'Choose how many tickets you want. You see the live seat count and the exact total before you confirm.' },
            { icon: Ticket, t: 'Get your reference', b: 'Your booking is confirmed instantly with a reference you can show at the door, and it lives in My bookings.' },
          ].map((s, i) => (
            <li key={s.t} className="relative rounded-[22px] bg-ink p-7 ring-1 ring-line">
              <span className="font-display text-7xl font-black leading-none text-sun" aria-hidden>{i + 1}</span>
              <s.icon className="absolute right-7 top-7 size-6 text-muted" aria-hidden />
              <h3 className="mt-6 text-3xl uppercase">{s.t}</h3>
              <p className="mt-3 leading-relaxed text-muted">{s.b}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Why Eventra ---------- */}
      <section aria-labelledby="why-h" className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
          <h2 id="why-h" className="text-[clamp(2.5rem,5vw,4rem)] uppercase">Booking without the fine print</h2>
          <dl className="grid gap-8 sm:grid-cols-3 lg:gap-6">
            {[
              { icon: Armchair, t: 'Live seat counts', b: 'The number you see is the number left. Two people can never be sold the same last seat.' },
              { icon: BadgeIndianRupee, t: 'The price is the price', b: 'No booking fees or surprise charges. The total you preview is the total you book.' },
              { icon: CalendarX2, t: 'Change of plans?', b: 'Cancel any booking before the event starts and your seats go straight back on sale.' },
            ].map((f) => (
              <div key={f.t}>
                <f.icon className="mb-4 size-7 text-pink" aria-hidden />
                <dt className="text-lg font-bold">{f.t}</dt>
                <dd className="mt-2 leading-relaxed text-muted">{f.b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <div className="notch-r relative overflow-hidden rounded-[28px] bg-pink px-8 py-14 text-pink-ink sm:px-14">
          <div className="perforation-v absolute bottom-6 right-[22%] top-6 hidden opacity-60 md:block" style={{ backgroundImage: 'linear-gradient(to bottom, currentColor 50%, transparent 0)' }} aria-hidden />
          <h2 className="max-w-[12ch] text-[clamp(3rem,7vw,6rem)] uppercase">Your next night out starts here</h2>
          <Button asChild size="lg" className="mt-8 bg-night text-paper hover:shadow-[0_8px_28px_-8px_var(--night)]">
            <Link to={user ? '/events' : '/register'}>{user ? 'Explore events' : 'Create a free account'}</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

function HeroTicket({
  t, i, sx, sy, reduce,
}: {
  t: (typeof HERO_TICKETS)[number]; i: number; sx: MotionValue<number>; sy: MotionValue<number>; reduce: boolean;
}) {
  const depth = [26, 34, 18][i]!;
  const x = useTransform(sx, (v) => t.x + v * depth);
  const y = useTransform(sy, (v) => t.y + v * depth);
  const rotate = useTransform(sx, (v) => t.rot + v * 6);
  return (
    <motion.div
      className="absolute left-1/2 top-6 -ml-[140px] w-[280px] sm:-ml-[160px] sm:w-[320px]"
      style={{ x, y, rotate, zIndex: i === 2 ? 3 : i }}
    >
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 180, rotate: -t.rot, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
        transition={{ delay: 0.35 + i * 0.12, type: 'spring', stiffness: 90, damping: 16 }}
      >
      <div className="notch-b">
        <Poster src={t.img} alt="" code={t.code} category="CONCERT" width={640} eager className="aspect-[4/5] rounded-t-[22px]" />
      </div>
      <div className="notch-t relative flex items-center justify-between rounded-b-[22px] bg-paper px-5 py-4 text-night">
        <div className="perforation absolute inset-x-4 top-0 opacity-40" style={{ backgroundImage: 'linear-gradient(to right, var(--night) 50%, transparent 0)' }} />
        <div>
          <div className="font-display text-3xl font-black uppercase leading-none">{t.title}</div>
          <div className="mt-1 text-sm font-semibold opacity-70">{t.line}</div>
        </div>
        <div className="font-display text-lg font-extrabold uppercase opacity-80 [writing-mode:vertical-rl]">{t.code}</div>
      </div>
      </motion.div>
    </motion.div>
  );
}
