import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarPlus, Printer, XCircle } from 'lucide-react';
import { bookingsApi } from '@/api/endpoints';
import { TicketStub } from '@/components/bookings/TicketStub';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { LoadError } from '@/components/ui/LoadError';
import { ASSUMED_HOURS, downloadIcs } from '@/lib/calendar';
import { plural } from '@/lib/format';

const BURST = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  return { x: Math.cos(a) * (70 + (i % 3) * 22), y: Math.sin(a) * (70 + (i % 3) * 22), c: i % 2 ? 'var(--brand)' : 'var(--sun)', s: 6 + (i % 3) * 3 };
});

export default function BookingSuccessPage() {
  const { id = '' } = useParams();
  const reduce = useReducedMotion();
  const q = useQuery({ queryKey: ['booking', id], queryFn: ({ signal }) => bookingsApi.get(id, signal) });

  if (q.isPending) return <div className="mx-auto max-w-4xl px-5 py-20"><Skeleton className="h-64" /></div>;
  if (q.isError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20">
        <LoadError error={q.error} thing="booking" notFoundBody="We couldn’t find this booking on your account." back={{ to: '/bookings', label: 'Go to my bookings' }} onRetry={() => q.refetch()} retrying={q.isFetching} />
      </div>
    );
  }
  const b = q.data.booking;

  // This URL can be revisited later: show the booking as it is now, not as it was.
  if (b.status === 'CANCELLED') {
    return (
      <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
        <div className="flex flex-col items-center text-center">
          <XCircle className="size-16 text-bad" aria-hidden />
          <h1 className="mt-6 text-[clamp(3rem,8vw,5.5rem)] uppercase">Booking cancelled</h1>
          <p className="mt-3 text-lg text-muted">These seats were released. You won’t be admitted with this reference.</p>
        </div>
        <div className="mt-12"><TicketStub booking={b} large linkTitle={false} /></div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg"><Link to="/bookings">View my bookings</Link></Button>
          <Button asChild size="lg" variant="outline"><Link to="/events">Browse events</Link></Button>
        </div>
      </div>
    );
  }
  const upcoming = !b.event.hasStarted;

  return (
    <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8 print:py-0">
      <div className="flex flex-col items-center text-center">
        <div className="relative grid size-24 place-items-center">
          {!reduce && BURST.map((p, i) => (
            <motion.span
              key={i}
              aria-hidden
              className="absolute rounded-full"
              style={{ width: p.s, height: p.s, background: p.c }}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0 }}
              animate={{ x: p.x, y: p.y, opacity: [0, 1, 0], scale: [0, 1, 0.6] }}
              transition={{ delay: 0.45, duration: 1.1, ease: 'easeOut' }}
            />
          ))}
          <motion.svg viewBox="0 0 96 96" className="size-24" aria-hidden initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
            <circle cx="48" cy="48" r="44" fill="var(--ok)" />
            <motion.path d="M28 49 l13 13 l27 -28" fill="none" stroke="var(--canvas)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.25, duration: 0.45, ease: 'easeOut' }} />
          </motion.svg>
        </div>
        <h1 className="mt-6 text-[clamp(3rem,8vw,5.5rem)] uppercase" tabIndex={-1}>Booking confirmed</h1>
        <p className="mt-3 text-lg text-muted" role="status">
          {plural(b.tickets, 'ticket')} reserved for you. Keep your reference handy at the door.
        </p>
      </div>

      {/* The ticket prints out of a slot */}
      <div className="relative mt-12">
        <div className="mx-auto h-3 w-[calc(100%+1rem)] -translate-x-2 rounded-full bg-line print:hidden" aria-hidden />
        <div className="-mt-1.5 overflow-hidden px-1 pb-10 pt-1.5">
          <motion.div initial={reduce ? false : { y: '-105%' }} animate={{ y: 0 }} transition={{ delay: 0.5, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}>
            <TicketStub booking={b} large linkTitle={false} />
          </motion.div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3 print:hidden">
        <Button asChild size="lg"><Link to="/bookings">View my bookings</Link></Button>
        <Button asChild size="lg" variant="outline"><Link to="/events">Continue exploring</Link></Button>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2 print:hidden">
        {upcoming && <Button variant="ghost" size="sm" onClick={() => downloadIcs(b)}><CalendarPlus /> Add to calendar</Button>}
        <Button variant="ghost" size="sm" onClick={() => window.print()}><Printer /> Print booking</Button>
      </div>
      {upcoming && (
        <p className="mt-3 text-center text-sm text-muted print:hidden">
          The calendar entry uses the organiser’s start time and an assumed {ASSUMED_HOURS}-hour duration, as events don’t list an end time yet.
        </p>
      )}
    </div>
  );
}
