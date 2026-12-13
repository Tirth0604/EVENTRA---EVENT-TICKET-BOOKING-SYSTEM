import { useSyncExternalStore } from 'react';

/**
 * Animation timing for the homepage, in seconds. Change values here to retime the
 * whole opening; everything else reads from this object.
 *
 * INTRO = the full-screen brand overlay (first homepage visit per browser session).
 * HERO  = the hero choreography, measured from when the hero starts. On the first visit
 *         it starts at INTRO.heroLead (while the overlay is clearing); afterwards at 0.
 */
export const INTRO = {
  icon: 0.6, // ticket mark scales/unblurs in
  word: 0.6, // EVENTRA slides out of the mark (starts when the icon finishes)
  fly: 1.2, // logo starts flying to the navbar
  flyDuration: 0.35,
  heroLead: 1.4, // when the hero choreography begins underneath
  navStart: 1.35, // navbar stagger (CSS, see index.css [data-nav-in])
} as const;

export const HERO = {
  headline: 0.1, // first line; then +lineStagger each
  lineStagger: 0.12,
  lineDuration: 0.65,
  copy: 0.55,
  ctas: 0.62,
  tickets: 0.45, // blurred silhouettes start assembling; +ticketStagger each
  ticketStagger: 0.13,
  ticketDuration: 0.9,
  stamp: 1.1,
  accents: 1.25,
  orbit: 1.4,
  orbitDuration: 1.0,
  float: 1.9, // continuous floating begins
} as const;

export const EASE = {
  out: [0.22, 1, 0.36, 1], // ~power3.out
  expo: [0.16, 1, 0.3, 1], // ~expo.out
  quart: [0.165, 0.84, 0.44, 1], // ~power4.out
  inOut: [0.65, 0, 0.35, 1], // ~power2.inOut
  back: [0.34, 1.56, 0.64, 1], // controlled back.out for the stamp
} as const;

type Phase = 'idle' | 'playing' | 'skipped' | 'done';
const SEEN_KEY = 'eventra-intro-seen';

function initialPhase(): Phase {
  if (typeof window === 'undefined' || import.meta.env.MODE === 'test') return 'idle';
  try {
    if (window.location.pathname !== '/') return 'idle';
    if (sessionStorage.getItem(SEEN_KEY)) return 'idle';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'idle';
    // Slow network or device: the app already took a while to start, so show the content now.
    if (performance.now() > 2000) return 'idle';
  } catch {
    return 'idle';
  }
  return 'playing';
}

let phase: Phase = initialPhase();
// Drives the CSS-only navbar stagger without re-rendering the header.
if (phase === 'playing') document.documentElement.dataset.intro = 'play';
const listeners = new Set<() => void>();

/** Ends the intro (once). 'skipped' makes the hero jump straight to its final state. */
export function endIntro(how: 'skipped' | 'done') {
  if (phase !== 'playing') return;
  phase = how;
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private mode: intro may replay, harmless */
  }
  // Stop the navbar stagger: now on skip, after it finishes otherwise (so later header changes don't animate).
  window.setTimeout(() => delete document.documentElement.dataset.intro, how === 'skipped' ? 0 : 800);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export function useIntroPhase() {
  return useSyncExternalStore(subscribe, () => phase, () => 'idle' as Phase);
}
