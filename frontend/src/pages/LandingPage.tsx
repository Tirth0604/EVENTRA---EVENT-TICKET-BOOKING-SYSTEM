import { useId, useRef } from 'react';
import { Link } from 'react-router';
import {
  motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue,
} from 'motion/react';
import { Armchair, BadgeIndianRupee, CalendarX2, Search, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/session';
import { sized } from '@/components/events/Poster';
import { cn } from '@/lib/cn';
import type { Category } from '@/types/api';

const u = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=75`;
const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Promotional artwork only — real inventory is fetched on /events.
 * Each stub is printed in a different ink so the fan reads as a set of real tickets.
 */
const HERO_TICKETS = [
  { img: u('1470229722913-7c0e2dbbafd3'), title: 'Arena nights', line: 'Concerts', code: 'Admit one', rot: -12, x: -128, y: 46, stub: 'bg-sun text-sun-ink' },
  { img: u('1540747913346-19e32dc3e97e'), title: 'Matchday', line: 'Sports', code: 'Gate 4', rot: 8, x: 128, y: 70, stub: 'bg-forest text-[#f8f3ea]' },
  { img: u('1503095396549-807759245b35'), title: 'Curtain up', line: 'Theatre', code: 'Row F', rot: -2, x: 0, y: 0, stub: 'bg-brand text-brand-ink' },
];

/** Riso duotone tiles: a grayscale photo multiplied onto a solid ink. */
const CATEGORIES: { cat: Category; label: string; img: string; ink: string; text: string }[] = [
  { cat: 'CONCERT', label: 'Concerts', img: u('1514525253161-7a46d19cd819'), ink: 'bg-brand', text: 'text-[#f8f3ea]' },
  { cat: 'COMEDY', label: 'Comedy', img: u('1527224857830-43a7acc85260'), ink: 'bg-sun', text: 'text-[#231b15]' },
  { cat: 'SPORTS', label: 'Sports', img: u('1531415074968-036ba1b575da'), ink: 'bg-forest', text: 'text-[#f8f3ea]' },
  { cat: 'THEATRE', label: 'Theatre', img: u('1507676184212-d03ab07a01bf'), ink: 'bg-blush', text: 'text-[#231b15]' },
  { cat: 'FESTIVAL', label: 'Festivals', img: u('1533174072545-7a4b6ad7a6c3'), ink: 'bg-bad', text: 'text-[#f8f3ea]' },
  { cat: 'CONFERENCE', label: 'Talks', img: u('1540575467063-178a50c2df87'), ink: 'bg-[#231b15]', text: 'text-[#eee5d5]' },
];

const MARQUEE = ['Concerts', 'Comedy', 'Sports', 'Theatre', 'Festivals', 'Conferences', 'Workshops', 'Art & culture'];
const HEADLINE = ['Life', 'happens', 'live.'];

export default function LandingPage() {
  const { user } = useSession();
  const reduce = useReducedMotion();
  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  // Cursor parallax for the ticket fan.
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 18 });
  const sy = useSpring(py, { stiffness: 120, damping: 18 });

  // As the hero scrolls away the fan lifts and the headline recedes.
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] });
  const fanLift = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -120]);
  const headFade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.25]);

  function onPointerMove(e: React.PointerEvent) {
    if (reduce || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  }

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section
        ref={hero}
        className="relative overflow-hidden"
        onPointerMove={onPointerMove}
        onPointerLeave={() => { px.set(0); py.set(0); }}
      >
        <div className="relative mx-auto grid max-w-[1400px] items-center gap-12 px-5 pb-16 pt-10 sm:px-8 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1.1fr_1fr] lg:pb-10">
          <motion.div style={{ opacity: headFade }}>
            <h1 className="font-display text-[clamp(5rem,15vw,12rem)] font-black uppercase leading-[0.8] tracking-[-0.02em]">
              {HEADLINE.map((word, i) => (
                <span key={word} className="block overflow-hidden pb-[0.04em]">
                  <motion.span
                    className="block"
                    initial={reduce ? false : { y: '105%' }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: EASE }}
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </h1>
            <motion.p
              className="mt-8 max-w-[36ch] text-lg leading-relaxed text-muted sm:text-xl"
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.6, ease: EASE }}
            >
              Concerts, matches, plays and talks across India. See exactly how many seats are left, then book in seconds.
            </motion.p>
            <motion.div
              className="mt-10 flex flex-wrap gap-3"
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6, ease: EASE }}
            >
              <Button asChild size="lg">
                <Link to="/events">Explore events</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                {user ? <Link to="/bookings">View my bookings</Link> : <Link to="/register">Create a free account</Link>}
              </Button>
            </motion.div>
          </motion.div>

          <motion.div ref={stage} style={{ y: fanLift }} className="relative mx-auto h-[460px] w-full max-w-[540px] sm:h-[540px]" aria-hidden>
            {HERO_TICKETS.map((t, i) => (
              <HeroTicket key={t.title} t={t} i={i} sx={sx} sy={sy} reduce={!!reduce} />
            ))}
            <Stamp className="absolute -left-1 top-0 z-10 sm:-left-4 sm:top-2" reduce={!!reduce} />
          </motion.div>
        </div>
      </section>

      {/* ---------- Marquee ---------- */}
      <div className="overflow-hidden py-6" aria-hidden>
      <div className="relative -mx-4 -rotate-[1.5deg] overflow-hidden bg-brand py-4 text-brand-ink">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] motion-reduce:animate-none">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center">
              {MARQUEE.map((m) => (
                <span key={m} className="flex items-center font-display text-4xl font-black uppercase leading-none">
                  <span className="px-7">{m}</span>
                  <span className="text-sun">✱</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      </div>

      {/* ---------- Categories ---------- */}
      <section aria-labelledby="cat-h" className="mx-auto mt-24 max-w-[1400px] px-5 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 id="cat-h" className="text-[clamp(2.5rem,5vw,4rem)] uppercase">Pick your kind of night</h2>
          <Link to="/events" className="font-semibold text-brand underline decoration-2 underline-offset-4 hover:decoration-sun">
            See every event
          </Link>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.map((c, i) => (
            <motion.li
              key={c.cat}
              initial={reduce ? false : { opacity: 0, y: 30, rotate: i % 2 ? 2 : -2 }}
              whileInView={{ opacity: 1, y: 0, rotate: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.06, duration: 0.6, ease: EASE }}
            >
              <Link
                to={`/events?category=${c.cat}`}
                className={cn('group relative block aspect-[3/4] overflow-hidden rounded-[22px] transition-transform duration-300 ease-[var(--ease-stage)] hover:-translate-y-1.5', c.ink)}
              >
                <img
                  src={sized(c.img, 400)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 size-full object-cover mix-blend-multiply grayscale brightness-[1.45] contrast-[1.15] transition-transform duration-700 ease-[var(--ease-stage)] group-hover:scale-110"
                />
                <span className={cn('absolute bottom-3 left-3 rounded-full px-3.5 pb-1.5 pt-2 font-display text-2xl font-black uppercase leading-none shadow-[0_6px_16px_-6px_rgb(var(--shadow)/0.5)] transition-transform duration-300 group-hover:-rotate-3', c.ink, c.text)}>
                  {c.label}
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </section>

      {/* ---------- How booking works: one ticket, three tear-off sections (a real sequence) ---------- */}
      <section aria-labelledby="how-h" className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <h2 id="how-h" className="max-w-[14ch] text-[clamp(2.5rem,5vw,4rem)] uppercase">From scroll to seat in three steps</h2>
        <motion.ol
          className="mt-10 grid overflow-hidden rounded-[26px] bg-surface ring-1 ring-line md:grid-cols-3"
          initial={reduce ? false : { opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          {[
            { icon: Search, ink: 'text-brand', t: 'Find it', b: 'Search by name or venue and filter by date, price and category. Results update as you type.' },
            { icon: Armchair, ink: 'text-sun-fg', t: 'Pick your seats', b: 'Choose how many tickets you want. You see the live seat count and the exact total before you confirm.' },
            { icon: Ticket, ink: 'text-ok', t: 'Get your reference', b: 'Your booking is confirmed instantly with a reference to show at the door. It lives in My bookings.' },
          ].map((s, i) => (
            <li key={s.t} className="relative p-8">
              {i > 0 && (
                <>
                  <div className="perforation absolute inset-x-6 top-0 md:hidden" aria-hidden />
                  <div className="perforation-v absolute inset-y-6 left-0 hidden md:block" aria-hidden />
                </>
              )}
              <span className={cn('font-display text-8xl font-black leading-none', s.ink)} aria-hidden>{i + 1}</span>
              <s.icon className="absolute right-8 top-8 size-6 text-muted" aria-hidden />
              <h3 className="mt-6 text-3xl uppercase">{s.t}</h3>
              <p className="mt-3 leading-relaxed text-muted">{s.b}</p>
            </li>
          ))}
        </motion.ol>
      </section>

      {/* ---------- Why Eventra ---------- */}
      <section aria-labelledby="why-h" className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr]">
          <h2 id="why-h" className="text-[clamp(2.5rem,5vw,4rem)] uppercase">Booking without the fine print</h2>
          <dl className="grid gap-8 sm:grid-cols-3 lg:gap-6">
            {[
              { icon: Armchair, bg: 'bg-brand text-brand-ink', t: 'Live seat counts', b: 'The number you see is the number left. Two people can never be sold the same last seat.' },
              { icon: BadgeIndianRupee, bg: 'bg-sun text-sun-ink', t: 'The price is the price', b: 'No booking fees or surprise charges. The total you preview is the total you book.' },
              { icon: CalendarX2, bg: 'bg-forest text-[#f8f3ea]', t: 'Change of plans?', b: 'Cancel any booking before the event starts and your seats go straight back on sale.' },
            ].map((f) => (
              <div key={f.t}>
                <span className={cn('mb-5 grid size-12 place-items-center rounded-full', f.bg)}>
                  <f.icon className="size-5" aria-hidden />
                </span>
                <dt className="text-lg font-bold">{f.t}</dt>
                <dd className="mt-2 leading-relaxed text-muted">{f.b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- Final CTA: a cobalt ticket ---------- */}
      <section className="mx-auto mt-28 max-w-[1400px] px-5 sm:px-8">
        <motion.div
          className="notch-r relative grid overflow-hidden rounded-[28px] bg-brand text-brand-ink md:grid-cols-[1fr_auto]"
          initial={reduce ? false : { opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, ease: EASE }}
        >
          <div className="px-8 py-14 sm:px-14">
            <h2 className="max-w-[12ch] text-[clamp(3rem,7vw,6rem)] uppercase">Your next night out starts here</h2>
            <Button asChild size="lg" variant="sun" className="mt-8">
              <Link to={user ? '/events' : '/register'}>{user ? 'Explore events' : 'Create a free account'}</Link>
            </Button>
          </div>
          <div className="relative hidden w-56 place-items-center md:grid" aria-hidden>
            <div
              className="absolute inset-y-6 left-0 w-[2px] opacity-50"
              style={{ backgroundImage: 'linear-gradient(to bottom, currentColor 50%, transparent 0)', backgroundSize: '2px 10px' }}
            />
            <span className="font-display text-4xl font-black uppercase tracking-wide [writing-mode:vertical-rl]">Admit one</span>
          </div>
        </motion.div>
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
      className="absolute left-1/2 top-4 -ml-[135px] w-[270px] sm:-ml-[155px] sm:w-[310px]"
      style={{ x, y, rotate, zIndex: i === 2 ? 3 : i }}
    >
      <motion.div
        className="drop-shadow-[0_24px_36px_rgb(var(--shadow)/0.22)]"
        initial={reduce ? false : { opacity: 0, y: 200, rotate: -t.rot, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
        transition={{ delay: 0.35 + i * 0.12, type: 'spring', stiffness: 90, damping: 16 }}
      >
        <div className="notch-b grain relative aspect-[4/5] overflow-hidden rounded-t-[22px] bg-raised">
          <img src={sized(t.img, 640)} alt="" loading="eager" decoding="async" className="size-full object-cover" />
        </div>
        <div className={cn('notch-t relative flex items-center justify-between rounded-b-[22px] px-5 py-4', t.stub)}>
          <div
            className="absolute inset-x-4 top-0 h-[2px] opacity-40"
            style={{ backgroundImage: 'linear-gradient(to right, currentColor 50%, transparent 0)', backgroundSize: '10px 2px' }}
          />
          <div>
            <div className="font-display text-3xl font-black uppercase leading-none">{t.title}</div>
            <div className="mt-1 text-sm font-semibold opacity-80">{t.line}</div>
          </div>
          <div className="font-display text-lg font-extrabold uppercase opacity-85 [writing-mode:vertical-rl]">{t.code}</div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** A rubber box-office stamp that slowly turns. */
function Stamp({ className, reduce }: { className?: string; reduce: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <motion.div
      className={cn('size-32 sm:size-36', className)}
      initial={reduce ? false : { opacity: 0, scale: 1.6, rotate: -30 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ delay: 1.05, type: 'spring', stiffness: 260, damping: 14 }}
    >
      <div className="relative grid size-full -rotate-12 place-items-center rounded-full bg-canvas text-bad ring-[3px] ring-bad">
        <svg viewBox="0 0 120 120" className="absolute inset-0 size-full animate-[spin-slow_22s_linear_infinite] motion-reduce:animate-none">
          <defs>
            <path id={id} d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
          </defs>
          <text className="fill-current font-display text-[13px] font-extrabold uppercase" letterSpacing="2.6">
            <textPath href={`#${id}`}>Box office open ✱ Book in seconds ✱</textPath>
          </text>
        </svg>
        <span className="font-display text-3xl font-black uppercase leading-none">Live</span>
      </div>
    </motion.div>
  );
}
