import { useEffect, useReducer, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowLeft, CalendarDays, Clock, Hash, MapPin } from 'lucide-react';
import { ApiError } from '@/api/client';
import { eventsApi } from '@/api/endpoints';
import { Poster } from '@/components/events/Poster';
import { availabilityLine, bookingBlockReason } from '@/components/events/EventCard';
import { QuantitySelector } from '@/components/bookings/QuantitySelector';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Skeleton, StatusTag } from '@/components/ui/misc';
import { LoadError } from '@/components/ui/LoadError';
import { newIdempotencyKey, useBookTickets } from '@/features/bookings/useBookTickets';
import { CATEGORY_LABEL, formatDate, formatINR, formatTime, place, plural } from '@/lib/format';
import type { EventItem } from '@/types/api';

export default function EventDetailPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const query = useQuery({
    queryKey: ['event', id],
    queryFn: ({ signal }) => eventsApi.get(id, signal),
    refetchInterval: 30_000, // keep the seat count reasonably fresh while someone is deciding
    refetchOnWindowFocus: 'always',
  });

  if (query.isPending) return <DetailSkeleton />;
  if (query.isError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20">
        <LoadError error={query.error} thing="event" notFoundBody="This event may have been removed by the organiser." back={{ to: '/events', label: 'Browse events' }} onRetry={() => query.refetch()} retrying={query.isFetching} />
      </div>
    );
  }

  return <EventDetail event={query.data.event} checkedAt={query.dataUpdatedAt} openBooking={params.get('book') === '1'} setOpenBooking={(o) => setParams(o ? { book: '1' } : {}, { replace: true })} />;
}

function EventDetail({ event, checkedAt, openBooking, setOpenBooking }: { event: EventItem; checkedAt: number; openBooking: boolean; setOpenBooking: (o: boolean) => void }) {
  const navigate = useNavigate();
  // The only limit is the seats left; the server enforces it again atomically.
  const maxQty = Math.max(1, event.seatsAvailable);
  const [qty, setQty] = useState(1);
  const [conflict, setConflict] = useState<string | null>(null);
  // What the customer reviewed: the price they agreed to and one key for this attempt (retries reuse it).
  const [attempt, setAttempt] = useState(() => ({ key: newIdempotencyKey(), price: event.ticketPrice, repriced: false }));
  const book = useBookTickets(event.id);

  // Re-render at the start time so booking closes even if no refresh happens in between.
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const ms = new Date(event.startsAt).getTime() - Date.now();
    if (ms <= 0 || ms > 2 ** 31 - 1) return;
    const t = setTimeout(tick, ms + 50);
    return () => clearTimeout(t);
  }, [event.startsAt]);
  const blocked = bookingBlockReason(event);

  const openReview = () => {
    setAttempt({ key: newIdempotencyKey(), price: event.ticketPrice, repriced: false });
    setConflict(null);
    setOpenBooking(true);
  };

  // Inventory can change while the page is open: keep the selection valid.
  useEffect(() => {
    if (qty > maxQty) setQty(maxQty);
  }, [maxQty, qty]);

  const total = event.ticketPrice * qty;
  const reviewedTotal = attempt.price * qty;

  async function confirm() {
    setConflict(null);
    try {
      const { booking } = await book.mutateAsync({ tickets: qty, idempotencyKey: attempt.key, expectedUnitPrice: attempt.price });
      navigate(`/booking/success/${booking.id}`, { replace: true });
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (!err || err.isNetwork || err.status >= 500) {
        // Unknown outcome: keep the same key so a retry can't create a second booking.
        setConflict('We couldn’t confirm whether your booking went through. It’s safe to try again: you won’t be booked twice.');
        return;
      }
      const details = err.details as { seatsAvailable?: number; unitPrice?: number } | undefined;
      // The server refused definitively, so nothing was booked: the next attempt is a new one.
      if (err.code === 'PRICE_CHANGED' && typeof details?.unitPrice === 'number') {
        setAttempt({ key: newIdempotencyKey(), price: details.unitPrice, repriced: true });
        setConflict(`The ticket price changed to ${formatINR(details.unitPrice)} while you were reviewing. Check the new total before you confirm.`);
      } else if (err.code === 'INSUFFICIENT_SEATS') {
        const left = details?.seatsAvailable ?? 0;
        setAttempt((a) => ({ ...a, key: newIdempotencyKey() }));
        setConflict(left === 0 ? 'Those seats just went. This event is now sold out.' : `Seats just changed: only ${plural(left, 'ticket')} left. Adjust your quantity and try again.`);
        if (left > 0) setQty((q) => Math.min(q, left));
      } else {
        setAttempt((a) => ({ ...a, key: newIdempotencyKey() }));
        setConflict(err.message);
      }
    }
  }

  const summary = (
    <div className="rounded-[22px] bg-surface p-6 ring-1 ring-line">
      <div className="flex items-baseline justify-between">
        <span className="text-muted">Per ticket</span>
        <span className="font-display text-4xl font-black">{formatINR(event.ticketPrice)}</span>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <StatusTag status={event.status} />
        <span className="text-sm text-muted">{availabilityLine(event)}</span>
      </div>
      <SeatMeter event={event} />
      <p className="mt-2 text-xs text-muted">
        Seat count refreshed {formatTime(new Date(checkedAt).toISOString())}. It can change before you confirm.
      </p>
      {blocked ? (
        <div className="mt-6">
          <Button size="lg" className="w-full" disabled aria-describedby="block-reason">Book tickets</Button>
          <p id="block-reason" className="mt-3 text-center text-sm font-semibold text-muted">{blocked}</p>
        </div>
      ) : (
        <>
          <div className="mt-6"><QuantitySelector label="Tickets" value={qty} max={maxQty} onChange={setQty} /></div>
          <div className="mt-5 flex items-baseline justify-between border-t border-line pt-5">
            <span className="font-semibold">Total</span>
            <span className="font-display text-4xl font-black text-brand" aria-live="polite">{formatINR(total)}</span>
          </div>
          <p className="mt-1 text-right text-sm text-muted">{qty} × {formatINR(event.ticketPrice)}, no booking fees</p>
          <Button size="lg" className="mt-5 w-full" onClick={openReview}>Review booking</Button>
        </>
      )}
    </div>
  );

  return (
    <article className="pb-28 lg:pb-0">
      {/* Poster hero */}
      <div className="relative">
        <Poster src={event.imageUrl} alt={`${event.name} at ${event.venue}`} code={event.eventCode} category={event.category} width={1600} priority className="h-[48vh] min-h-[320px] w-full sm:h-[58vh]" />
        <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/40 to-canvas/10" />
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto max-w-[1400px] px-5 pb-8 sm:px-8">
            <Link to="/events" className="mb-6 inline-flex items-center gap-2 rounded-full bg-canvas/60 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-canvas">
              <ArrowLeft className="size-4" aria-hidden /> All events
            </Link>
            <p className="text-lg font-semibold text-sun-fg">{CATEGORY_LABEL[event.category]}</p>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="mt-2 max-w-[18ch] text-[clamp(3rem,8vw,7rem)] uppercase"
            >
              {event.name}
            </motion.h1>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 pt-10 sm:px-8 lg:grid-cols-[1fr_400px]">
        <div>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Fact icon={<CalendarDays />} label="Date">{formatDate(event.startsAt, { weekday: 'long', month: 'long' })}</Fact>
            <Fact icon={<Clock />} label="Starts">{formatTime(event.startsAt)} IST</Fact>
            <Fact icon={<MapPin />} label="Venue">{place(event)}</Fact>
            <Fact icon={<Hash />} label="Event code">{event.eventCode}</Fact>
          </dl>
          <section className="mt-12" aria-labelledby="about-h">
            <h2 id="about-h" className="text-4xl uppercase">About this event</h2>
            <p className="mt-4 max-w-[68ch] whitespace-pre-line text-lg leading-relaxed text-muted">{event.description || 'The organiser hasn’t added a description yet.'}</p>
          </section>
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Booking summary">
          {summary}
        </aside>
      </div>

      {/* Mobile sticky CTA */}
      {!blocked && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/90 p-4 backdrop-blur-xl lg:hidden">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-display text-2xl font-black leading-none">{formatINR(total)}</div>
              <div className="text-sm text-muted">{plural(qty, 'ticket')}</div>
            </div>
            <Button size="lg" onClick={openReview}>Review booking</Button>
          </div>
        </div>
      )}

      {/* Booking drawer */}
      <Modal
        open={openBooking && !blocked}
        onOpenChange={(o) => { setOpenBooking(o); if (!o) setConflict(null); }}
        title="Confirm your booking"
        description="Check the details below. Your seats are only reserved once you confirm."
      >
        <div className="notch-b rounded-t-2xl bg-raised p-5">
          <p className="font-display text-3xl font-black uppercase leading-none">{event.name}</p>
          <p className="mt-2 text-sm text-muted">{formatDate(event.startsAt, { weekday: 'short' })}, {formatTime(event.startsAt)} IST</p>
          <p className="text-sm text-muted">{place(event)}</p>
        </div>
        <div className="notch-t relative rounded-b-2xl bg-raised p-5">
          <div className="perforation absolute inset-x-4 top-0" aria-hidden />
          <QuantitySelector value={qty} max={maxQty} onChange={(n) => { setQty(n); setConflict(null); }} disabled={book.isPending} />
          <dl className="mt-5 grid gap-2 text-[15px]">
            <div className="flex justify-between"><dt className="text-muted">Unit price</dt><dd>{formatINR(attempt.price)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Quantity</dt><dd>{qty}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Available now</dt><dd>{plural(event.seatsAvailable, 'seat')}</dd></div>
            <div className="mt-2 flex items-baseline justify-between border-t border-line pt-3">
              <dt className="font-semibold">Total</dt>
              <dd className="font-display text-4xl font-black text-brand">{formatINR(reviewedTotal)}</dd>
            </div>
          </dl>
        </div>
        {conflict && (
          <p role="alert" className="mt-4 rounded-xl bg-sun-fg/10 px-4 py-3 text-sm font-semibold text-sun-fg ring-1 ring-sun-fg/40">{conflict}</p>
        )}
        <p className="mt-4 text-sm text-muted">No payment is taken: Eventra doesn’t process payments yet. If the price changes before you confirm, we’ll ask you again.</p>
        <Button size="lg" className="mt-5 w-full" onClick={confirm} loading={book.isPending} disabled={event.seatsAvailable === 0}>
          {book.isPending ? 'Booking your seats' : attempt.repriced ? `Confirm ${plural(qty, 'ticket')} at ${formatINR(attempt.price)}` : `Confirm ${plural(qty, 'ticket')}`}
        </Button>
      </Modal>
    </article>
  );
}

function SeatMeter({ event }: { event: EventItem }) {
  const sold = event.totalSeats - event.seatsAvailable;
  const pct = event.totalSeats ? (sold / event.totalSeats) * 100 : 0;
  return (
    <div className="mt-4">
      <div className="h-2 overflow-hidden rounded-full bg-raised" role="meter" aria-valuemin={0} aria-valuemax={event.totalSeats} aria-valuenow={sold} aria-label="Seats sold">
        <motion.div className="h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <p className="mt-2 text-sm text-muted">{plural(sold, 'seat')} booked of {event.totalSeats.toLocaleString('en-IN')}</p>
    </div>
  );
}

function Fact({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    // Only dt/dd directly inside each <dl> group; the icon is positioned, not a sibling.
    <div className="relative rounded-2xl bg-surface p-5 pl-[3.75rem] ring-1 ring-line">
      <dt className="text-sm text-muted">
        <span className="absolute left-5 top-5 text-brand [&_svg]:size-6" aria-hidden>{icon}</span>
        {label}
      </dt>
      <dd className="mt-0.5 text-lg font-semibold">{children}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading event">
      <Skeleton className="h-[52vh] rounded-none" />
      <div className="mx-auto grid max-w-[1400px] gap-12 px-5 pt-10 sm:px-8 lg:grid-cols-[1fr_400px]">
        <div className="grid gap-4"><Skeleton className="h-24" /><Skeleton className="h-40" /></div>
        <Skeleton className="h-80" />
      </div>
    </div>
  );
}
