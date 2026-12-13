import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { SiteHeader } from './SiteHeader';
import { FullPageLoader } from './FullPageLoader';
import { Logo } from '@/components/brand/Logo';
import { useOnline } from '@/hooks/useOnline';
import { ScrollToTop } from './ScrollToTop';
import { IntroOverlay } from './IntroOverlay';
import { useIntroPhase } from '@/lib/intro';

export function RootLayout() {
  const { pathname } = useLocation();
  const online = useOnline();
  const reduce = useReducedMotion();
  const introPlaying = useIntroPhase() === 'playing';
  return (
    <div className="flex min-h-dvh flex-col">
      {/* While the intro covers the page, nothing behind it can take focus (Tab reaches "Skip intro"). */}
      <div className="contents" inert={introPlaying}>
      <a href="#main" className="fixed left-4 top-3 z-[60] -translate-y-20 rounded-full bg-sun px-4 py-2 font-semibold text-sun-ink focus:translate-y-0">
        Skip to content
      </a>
      <ScrollToTop />
      <SiteHeader />
      {!online && (
        <div role="status" className="flex items-center justify-center gap-2 bg-sun px-4 py-2 text-sm font-semibold text-sun-ink">
          <WifiOff className="size-4" /> You’re offline. Bookings and searches will work again once you reconnect.
        </div>
      )}
      {/* At least a screen tall (minus the 4rem header): the footer starts below the fold, so it can't
          visibly jump when a lazily loaded page arrives (that was the main source of layout shift). */}
      <main id="main" tabIndex={-1} className="min-h-[calc(100dvh-4rem)] flex-1 outline-none">
        <Suspense fallback={<FullPageLoader />}>
          <motion.div
            key={pathname.startsWith('/admin') ? '/admin' : pathname}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </Suspense>
      </main>
      <SiteFooter />
      </div>
      <IntroOverlay />
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-muted">Discover. Book. Experience. Concerts, conferences, sports and theatre across India.</p>
        </div>
        <nav aria-label="Footer">
          <h2 className="mb-3 font-sans text-sm font-bold text-fg">Explore</h2>
          <ul className="grid gap-2 text-muted">
            <li><Link className="hover:text-fg" to="/events">All events</Link></li>
            <li><Link className="hover:text-fg" to="/events?category=CONCERT">Concerts</Link></li>
            <li><Link className="hover:text-fg" to="/events?category=SPORTS">Sports</Link></li>
            <li><Link className="hover:text-fg" to="/bookings">My bookings</Link></li>
          </ul>
        </nav>
        <nav aria-label="Help and policies">
          <h2 className="mb-3 font-sans text-sm font-bold text-fg">Help</h2>
          <ul className="grid gap-2 text-muted">
            <li><Link className="hover:text-fg" to="/support">Support</Link></li>
            <li><Link className="hover:text-fg" to="/terms">Booking terms</Link></li>
            <li><Link className="hover:text-fg" to="/privacy">Privacy</Link></li>
          </ul>
        </nav>
        <div className="text-sm text-muted">
          <h2 className="mb-3 font-sans text-sm font-bold text-fg">About payments</h2>
          <p>No payments are taken: bookings reserve seats only, and Eventra doesn’t process payments yet. Event photography from Unsplash.</p>
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-sm text-muted">© {new Date().getFullYear()} Eventra</div>
    </footer>
  );
}
