import { useEffect, useId, useRef } from 'react';
import { animate, motion } from 'motion/react';
import { TicketMark } from '@/components/brand/Logo';
import { EASE, INTRO, endIntro, useIntroPhase } from '@/lib/intro';

/** Full-screen brand intro, first homepage visit per session only. Never blocks: skippable, self-removing. */
export function IntroOverlay() {
  return useIntroPhase() === 'playing' ? <IntroScene /> : null;
}

function IntroScene() {
  const bg = useRef<HTMLDivElement>(null);
  const logo = useRef<HTMLDivElement>(null);
  const sweepId = useId().replace(/:/g, '');

  useEffect(() => {
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden'; // no scrolling under the overlay
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && endIntro('skipped');
    window.addEventListener('keydown', onKey);

    const anims: { stop: () => void }[] = [];
    const flyTimer = window.setTimeout(() => {
      const from = logo.current?.getBoundingClientRect();
      const to = document.querySelector('[data-brand-logo]')?.getBoundingClientRect();
      if (logo.current && from && to && to.width > 0) {
        // Land the intro logo exactly on the navbar logo.
        anims.push(
          animate(
            logo.current,
            {
              x: to.left + to.width / 2 - (from.left + from.width / 2),
              y: to.top + to.height / 2 - (from.top + from.height / 2),
              scale: to.height / from.height,
            },
            { duration: INTRO.flyDuration, ease: EASE.inOut },
          ),
          animate(logo.current, { opacity: 0 }, { delay: INTRO.flyDuration - 0.08, duration: 0.15 }),
        );
      }
      if (bg.current) anims.push(animate(bg.current, { opacity: 0 }, { duration: INTRO.flyDuration, ease: EASE.inOut }));
    }, INTRO.fly * 1000);
    const doneTimer = window.setTimeout(() => endIntro('done'), (INTRO.fly + INTRO.flyDuration + 0.1) * 1000);

    return () => {
      window.clearTimeout(flyTimer);
      window.clearTimeout(doneTimer);
      anims.forEach((a) => a.stop());
      window.removeEventListener('keydown', onKey);
      html.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[70]" role="presentation">
      <div ref={bg} className="absolute inset-0 bg-canvas" aria-hidden>
        {/* soft spotlight */}
        <div className="absolute left-1/2 top-1/2 size-[680px] -translate-x-1/2 -translate-y-1/2">
          <motion.div
            className="size-full rounded-full bg-[radial-gradient(circle,var(--surface)_0%,transparent_62%)]"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: EASE.out }}
          />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
        <div ref={logo} className="relative flex items-center">
          {/* ticket mark */}
          <motion.div
            className="relative"
            initial={{ opacity: 0, scale: 0.65, rotate: -10, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, rotate: 0, filter: 'blur(0px)' }}
            transition={{ duration: INTRO.icon, ease: EASE.expo }}
          >
            <TicketMark className="h-16 w-auto sm:h-20">
              <defs>
                <clipPath id={`${sweepId}-c`}>
                  <path d="M0.5 1H33.5V7Q25.5 12 33.5 17V23H0.5V17Q8.5 12 0.5 7Z" />
                </clipPath>
                <linearGradient id={`${sweepId}-g`} x1="0" x2="1">
                  <stop offset="0" stopColor="#fffbea" stopOpacity="0" />
                  <stop offset=".5" stopColor="#fffbea" stopOpacity=".55" />
                  <stop offset="1" stopColor="#fffbea" stopOpacity="0" />
                </linearGradient>
              </defs>
              <g clipPath={`url(#${sweepId}-c)`}>
                <motion.rect
                  y="-6" width="12" height="36" fill={`url(#${sweepId}-g)`} transform="skewX(-20)"
                  initial={{ attrX: -20 }} animate={{ attrX: 48 }}
                  transition={{ delay: 0.3, duration: 0.6, ease: EASE.inOut }}
                />
              </g>
            </TicketMark>
            {/* two thin orbit trails */}
            <div className="absolute left-1/2 top-1/2 size-[220px] -translate-x-1/2 -translate-y-1/2 sm:size-[260px]">
            <motion.svg
              viewBox="0 0 200 200"
              className="size-full overflow-visible"
              initial={{ rotate: -40, opacity: 0 }}
              animate={{ rotate: 70, opacity: [0, 1, 1, 0] }}
              transition={{ duration: 1.15, ease: EASE.out, opacity: { times: [0, 0.2, 0.75, 1], duration: 1.15 } }}
            >
              <motion.circle cx="100" cy="100" r="78" fill="none" stroke="var(--brand)" strokeWidth="1" strokeLinecap="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 0.28 }} transition={{ duration: 0.9, ease: EASE.out }} />
              <motion.circle cx="100" cy="100" r="94" fill="none" stroke="var(--line)" strokeWidth="0.8" strokeLinecap="round" transform="rotate(160 100 100)"
                initial={{ pathLength: 0 }} animate={{ pathLength: 0.4 }} transition={{ duration: 1, delay: 0.1, ease: EASE.out }} />
            </motion.svg>
            </div>
          </motion.div>

          {/* EVENTRA slides out of the mark (width grows so the pair stays centred) */}
          <motion.div
            className="overflow-hidden"
            initial={{ width: 0 }}
            animate={{ width: 'auto' }}
            transition={{ delay: INTRO.icon, duration: 0.5, ease: EASE.out }}
          >
            <motion.span
              className="block whitespace-nowrap bg-[linear-gradient(100deg,var(--fg)_42%,var(--surface)_50%,var(--fg)_58%)] bg-[length:300%_100%] bg-clip-text pl-4 font-display text-7xl font-black uppercase leading-none tracking-[0.02em] text-transparent sm:pl-5 sm:text-8xl"
              initial={{ x: 20, opacity: 0, backgroundPosition: '100% 0' }}
              animate={{ x: 0, opacity: 1, backgroundPosition: '0% 0' }}
              transition={{
                delay: INTRO.icon,
                duration: 0.5,
                ease: EASE.out,
                backgroundPosition: { delay: INTRO.icon + 0.25, duration: 0.6, ease: EASE.inOut },
              }}
            >
              Eventra
            </motion.span>
          </motion.div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => endIntro('skipped')}
        className="absolute bottom-6 right-6 rounded-full px-4 py-2 text-sm font-semibold text-muted ring-1 ring-line transition-colors hover:bg-raised hover:text-fg"
      >
        Skip intro
      </button>
    </div>
  );
}
