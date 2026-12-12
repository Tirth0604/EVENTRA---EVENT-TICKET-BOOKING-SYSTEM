import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  motion, useInView, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue,
} from 'motion/react';
import { ArrowRight, Armchair, BadgeIndianRupee, CalendarX2, Search, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/session';
import { sized } from '@/components/events/Poster';
import { cn } from '@/lib/cn';
import { EASE, HERO, INTRO, useIntroPhase } from '@/lib/intro';
import type { Category } from '@/types/api';

const u = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=75`;

/**
 * Promotional artwork only — real inventory is fetched on /events.
 * Each stub is printed in a different ink so the fan reads as a set of real tickets.
 */
const HERO_TICKETS = [
  { img: u('1470229722913-7c0e2dbbafd3'), title: 'Arena nights', line: 'Concerts', code: 'Admit one', rot: -12, x: -128, y: 46, stub: 'bg-fg text-canvas' },
  { img: u('1540747913346-19e32dc3e97e'), title: 'Matchday', line: 'Sports', code: 'Gate 4', rot: 8, x: 128, y: 70, stub: 'bg-surface text-fg' },
  { img: u('1503095396549-807759245b35'), title: 'Curtain up', line: 'Theatre', code: 'Row F', rot: -2, x: 0, y: 0, stub: 'bg-brand text-brand-ink' },
];

/** Full-colour photo tiles that zoom on hover. */
const CATEGORIES: { cat: Category; label: string; img: string }[] = [
  { cat: 'CONCERT', label: 'Concerts', img: u('1514525253161-7a46d19cd819') },
  { cat: 'COMEDY', label: 'Comedy', img: u('1527224857830-43a7acc85260') },
  { cat: 'SPORTS', label: 'Sports', img: u('1531415074968-036ba1b575da') },
  { cat: 'THEATRE', label: 'Theatre', img: u('1507676184212-d03ab07a01bf') },
  { cat: 'FESTIVAL', label: 'Festivals', img: u('1533174072545-7a4b6ad7a6c3') },
  { cat: 'CONFERENCE', label: 'Talks', img: u('1540575467063-178a50c2df87') },
];

const MARQUEE = ['Concerts', 'Comedy', 'Sports', 'Theatre', 'Festivals', 'Conferences', 'Workshops', 'Art & culture'];
const HEADLINE = ['Life', 'happens', 'live.'];

export default function LandingPage() {
  const { user } = useSession();
  const reduce = useReducedMotion();
  const phase = useIntroPhase();
  // On the first visit the hero waits for the intro overlay; skipping remounts it in its final state.
  const [startPhase] = useState(phase);
  const skippedNow = startPhase === 'playing' && phase === 'skipped';
  const base = startPhase === 'playing' ? INTRO.heroLead : 0;

  return (
    <>
      <Hero key={skippedNow ? 'skipped' : 'live'} base={base} still={!!reduce || skippedNow} signedIn={!!user} />

      {/* ---------- Marquee ---------- */}
      <div className="overflow-hidden py-6" aria-hidden>
      <div className="relative -mx-4 -rotate-[1.5deg] overflow-hidden bg-fg py-4 text-canvas">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] motion-reduce:animate-none">
          {[0, 1].map((k) => (
            <div key={k} className="flex shrink-0 items-center">
              {MARQUEE.map((m) => (
                <span key={m} className="flex items-center font-display text-4xl font-black uppercase leading-none">
                  <span className="px-7">{m}</span>
                  <span className="opacity-40">✱</span>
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
          <Link to="/events" className="font-semibold text-brand underline decoration-2 underline-offset-4 hover:decoration-fg">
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
              transition={{ delay: i * 0.06, duration: 0.6, ease: EASE.out }}
            >
              <Link
                to={`/events?category=${c.cat}`}
                className="group relative block aspect-[3/4] overflow-hidden rounded-[22px] bg-fg transition-transform duration-300 ease-[var(--ease-stage)] hover:-translate-y-1.5"
              >
                <img
                  src={sized(c.img, 400)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-[var(--ease-stage)] group-hover:scale-110"
                />
                <span className="absolute bottom-3 left-3 rounded-full bg-canvas px-3.5 pb-1.5 pt-2 font-display text-2xl font-black uppercase leading-none text-fg transition-[transform,background-color,color] duration-300 group-hover:-rotate-3 group-hover:bg-brand group-hover:text-brand-ink">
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
          transition={{ duration: 0.7, ease: EASE.out }}
        >
          {[
            { icon: Search, ink: 'text-brand', t: 'Find it', b: 'Search by name, venue or city and filter by date, price and category. Results update as you type.' },
            { icon: Armchair, ink: 'text-fg', t: 'Choose ticket quantity', b: 'Pick how many tickets you want. You see the seats left and the exact total before you confirm.' },
            { icon: Ticket, ink: 'text-fg', t: 'Get your reference', b: 'Once you confirm, you get a booking reference to show at the door. It stays in My bookings.' },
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
              { icon: Armchair, bg: 'bg-fg text-canvas', t: 'No double-selling', b: 'Seats are checked again the moment you confirm, so two people can never be sold the same last seat.' },
              { icon: BadgeIndianRupee, bg: 'bg-fg text-canvas', t: 'The price is the price', b: 'No booking fees. If the price changes while you’re reviewing, we show the new total and ask you again.' },
              { icon: CalendarX2, bg: 'bg-fg text-canvas', t: 'Change of plans?', b: 'Cancel any booking before the event starts and your seats go straight back on sale.' },
            ].map((f) => (
              <div key={f.t}>
                {/* the icon lives inside <dt>: a <dl> group may only hold dt/dd */}
                <dt className="text-lg font-bold">
                <span className={cn('mb-5 grid size-12 place-items-center rounded-full', f.bg)}>
                  <f.icon className="size-5" aria-hidden />
                </span>
                {f.t}</dt>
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
          transition={{ duration: 0.6, ease: EASE.out }}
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

function Hero({ base, still, signedIn }: { base: number; still: boolean; signedIn: boolean }) {
  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const inView = useInView(hero);
  const [hovered, setHovered] = useState<number | null>(null);

  // Cursor parallax + tilt (mouse only; motion values, no React state per move).
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 120, damping: 18 });
  const sy = useSpring(py, { stiffness: 120, damping: 18 });
  const rotateX = useTransform(sy, (v) => v * -9);
  const rotateY = useTransform(sx, (v) => v * 9);

  // As the hero scrolls away the fan lifts and the headline recedes.
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] });
  const fanLift = useTransform(scrollYProgress, [0, 1], [0, still ? 0 : -120]);
  const headFade = useTransform(scrollYProgress, [0, 0.8], [1, still ? 1 : 0.25]);

  function onPointerMove(e: React.PointerEvent) {
    if (still || e.pointerType !== 'mouse' || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    px.set(Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5)));
    py.set(Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5)));
  }
  const rise = (delay: number) => ({ delay: base + delay, duration: 0.6, ease: EASE.out });

  return (
    <section
      ref={hero}
      data-float={inView ? 'on' : 'off'}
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
                  className="block origin-bottom-left"
                  initial={still ? false : { y: '110%', rotate: 2 }}
                  animate={{ y: 0, rotate: 0 }}
                  transition={{ delay: base + HERO.headline + i * HERO.lineStagger, duration: HERO.lineDuration, ease: EASE.quart }}
                >
                  {word}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.p
            className="mt-8 max-w-[36ch] text-lg leading-relaxed text-muted sm:text-xl"
            initial={still ? false : { opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={rise(HERO.copy)}
          >
            Concerts, matches, plays and talks across India. See exactly how many seats are left, then book in seconds.
          </motion.p>
          <div className="mt-10 flex flex-wrap gap-3">
            <motion.div initial={still ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={rise(HERO.ctas)}>
              <Magnetic off={still}>
                <Button asChild size="lg" className="group hover:scale-[1.03]">
                  <Link to="/events">
                    Explore events
                    <span className="-ml-2 grid w-0 overflow-hidden opacity-0 transition-all duration-300 ease-[var(--ease-stage)] group-hover:ml-0 group-hover:w-4 group-hover:opacity-100" aria-hidden>
                      <ArrowRight />
                    </span>
                  </Link>
                </Button>
              </Magnetic>
            </motion.div>
            <motion.div initial={still ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={rise(HERO.ctas + 0.08)}>
              <Button asChild size="lg" variant="outline" className="group isolate overflow-hidden hover:text-brand-ink hover:ring-brand">
                <Link to={signedIn ? '/bookings' : '/register'}>
                  {/* cream-to-forest fill */}
                  <span className="absolute inset-0 -z-10 origin-left scale-x-0 bg-brand transition-transform duration-300 ease-[var(--ease-stage)] group-hover:scale-x-100" aria-hidden />
                  {signedIn ? 'View my bookings' : 'Create a free account'}
                </Link>
              </Button>
            </motion.div>
          </div>
        </motion.div>

        <div className="[perspective:1200px]">
          <motion.div ref={stage} style={{ y: fanLift, rotateX, rotateY }} className="relative mx-auto h-[460px] w-full max-w-[540px] sm:h-[540px]" aria-hidden>
            {/* ground shadow breathes with the front ticket */}
            <motion.div
              className="absolute inset-x-[14%] bottom-2 h-12"
              initial={still ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: base + HERO.tickets + 0.3, duration: 0.8 }}
            >
              <div className="hero-shadow size-full rounded-[50%] bg-[rgb(var(--shadow)/0.22)] blur-xl" />
            </motion.div>
            {!still && <Orbit part="back" delay={base + HERO.orbit} />}
            {HERO_TICKETS.map((t, i) => (
              <HeroTicket key={t.title} t={t} i={i} sx={sx} sy={sy} still={still} base={base} hovered={hovered} onHover={setHovered} />
            ))}
            {!still && <Orbit part="front" delay={base + HERO.orbit} />}
            <Stamp className="absolute -left-1 top-0 z-10 sm:-left-4 sm:top-2" still={still} delay={base + HERO.stamp} />
            <svg viewBox="0 0 40 40" className="absolute right-0 top-4 z-10 size-14 sm:right-2" fill="none" stroke="var(--brand)" strokeWidth="3" strokeLinecap="round">
              {['M8 18L13 9', 'M18 24L27 20', 'M3 11L4 3'].map((d, i) => (
                <motion.path
                  key={d}
                  d={d}
                  initial={still ? false : { pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ delay: base + HERO.accents + i * 0.08, duration: 0.3, ease: EASE.out }}
                />
              ))}
            </svg>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/** Small pull toward the pointer (mouse only, max ~5px). */
function Magnetic({ children, off }: { children: React.ReactNode; off: boolean }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const style = { x: useSpring(x, { stiffness: 300, damping: 20 }), y: useSpring(y, { stiffness: 300, damping: 20 }) };
  return (
    <motion.div
      className="inline-flex"
      style={style}
      onPointerMove={(e) => {
        if (off || e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set(((e.clientX - r.left) / r.width - 0.5) * 10);
        y.set(((e.clientY - r.top) / r.height - 0.5) * 10);
      }}
      onPointerLeave={() => { x.set(0); y.set(0); }}
    >
      {children}
    </motion.div>
  );
}

/**
 * One pass of light around the ticket stack. Drawn twice with the same geometry:
 * the back half under the cards, the front half over them, so it wraps in depth.
 */
function Orbit({ part, delay }: { part: 'back' | 'front'; delay: number }) {
  const id = useId().replace(/:/g, '');
  const front = part === 'front';
  const ring = (stroke: string, width: number, opacity: number) => (
    <ellipse
      cx="270" cy="300" rx="315" ry="90" pathLength={1} fill="none" stroke={stroke} strokeWidth={width} strokeOpacity={opacity}
      strokeLinecap="round" strokeDasharray="0.26 0.74" className="hero-orbit" style={{ animationDelay: `${delay}s` }}
    />
  );
  return (
    <svg viewBox="0 0 540 540" className={cn('pointer-events-none absolute inset-0 size-full overflow-visible', front ? 'z-[4]' : 'z-0')}>
      <defs>
        <clipPath id={id}>
          <rect x="-200" width="940" y={front ? 300 : -200} height={front ? 400 : 500} />
        </clipPath>
      </defs>
      <g transform="rotate(-14 270 300)">
        <g clipPath={`url(#${id})`} className="hero-orbit-fade" style={{ animationDelay: `${delay}s` }}>
          {ring('var(--brand)', 12, 0.16)}
          {ring('var(--brand)', 3.5, 0.75)}
          {ring('#fffbe6', 1.2, 1)}
        </g>
      </g>
    </svg>
  );
}

/** Where each ticket enters from, relative to its resting place (concert, sports, theatre). */
const ENTRY = [
  { x: -100, y: 65, rotate: -13, scale: 0.8 },
  { x: 100, y: 45, rotate: 17, scale: 0.8 },
  { x: 0, y: -70, rotate: -10, scale: 0.85 },
];
/** Idle float: each ticket has its own height, tilt, speed and start, so they never move in sync. */
const FLOAT = [
  { '--fy': '-6px', '--fr': '-1deg', '--fd': '3.1s', at: 0 },
  { '--fy': '-5px', '--fr': '1.2deg', '--fd': '2.7s', at: 0.5 },
  { '--fy': '-9px', '--fr': '0.8deg', '--fd': '3.4s', at: 0.2 },
];

function HeroTicket({
  t, i, sx, sy, still, base, hovered, onHover,
}: {
  t: (typeof HERO_TICKETS)[number]; i: number; sx: MotionValue<number>; sy: MotionValue<number>; still: boolean; base: number;
  hovered: number | null; onHover: (i: number | null) => void;
}) {
  const depth = [26, 34, 18][i]!;
  const x = useTransform(sx, (v) => t.x + v * depth);
  const y = useTransform(sy, (v) => t.y + v * depth);
  const rotate = useTransform(sx, (v) => t.rot + v * 6);
  const isHovered = hovered === i;
  // Neighbours step aside from the hovered ticket.
  const spread = hovered === null || isHovered ? 0 : Math.sign(t.x - HERO_TICKETS[hovered]!.x) * 22;
  const { at, ...float } = FLOAT[i]!;
  return (
    <motion.div
      className="absolute left-1/2 top-4 -ml-[135px] w-[270px] sm:-ml-[155px] sm:w-[310px]"
      style={{ x, y, rotate, zIndex: isHovered ? 6 : i === 2 ? 3 : i + 1 }}
    >
      <motion.div
        onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(i)}
        onPointerLeave={() => onHover(null)}
        animate={{ x: spread, y: isHovered ? -16 : 0, scale: isHovered ? 1.05 : 1, rotate: isHovered ? -t.rot * 0.6 : 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      >
        <motion.div
          initial={still ? false : { opacity: 0, ...ENTRY[i], filter: 'blur(12px)' }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: 1, filter: 'blur(0px)' }}
          transition={{ delay: base + HERO.tickets + i * HERO.ticketStagger, duration: HERO.ticketDuration, ease: EASE.expo }}
        >
          <div className="hero-float" style={{ ...float, animationDelay: `${base + HERO.float + at}s` } as React.CSSProperties}>
            <div className={cn('transition-[filter] duration-300', isHovered ? 'drop-shadow-[0_34px_44px_rgb(var(--shadow)/0.32)]' : 'drop-shadow-[0_24px_36px_rgb(var(--shadow)/0.22)]')}>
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
            </div>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** A rubber box-office stamp that slowly turns. */
function Stamp({ className, still, delay }: { className?: string; still: boolean; delay: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <motion.div
      className={cn('size-32 sm:size-36', className)}
      initial={still ? false : { opacity: 0, scale: 0, rotate: -30 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ delay, duration: 0.45, ease: EASE.back }}
    >
      <div className="relative grid size-full -rotate-12 place-items-center rounded-full bg-canvas text-brand ring-[3px] ring-brand">
        <svg viewBox="0 0 120 120" className="absolute inset-0 size-full animate-[spin-slow_30s_linear_infinite] motion-reduce:animate-none">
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
