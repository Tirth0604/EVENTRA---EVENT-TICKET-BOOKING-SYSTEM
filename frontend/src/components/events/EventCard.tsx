import { forwardRef } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { MapPin } from 'lucide-react';
import type { EventItem } from '@/types/api';
import { CATEGORY_LABEL, dateParts, formatDate, formatINR, place, plural } from '@/lib/format';
import { StatusTag } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Poster } from './Poster';

/** Why booking is closed, if it is. Checks the clock too, so a page left open past the start stops offering booking. */
export function bookingBlockReason(e: Pick<EventItem, 'status' | 'startsAt'>, now = Date.now()) {
  if (e.status === 'ENDED' || new Date(e.startsAt).getTime() <= now) return 'This event has already started';
  if (e.status === 'SOLD_OUT') return 'Sold out — no seats left';
  return null;
}

export function availabilityLine(e: Pick<EventItem, 'status' | 'seatsAvailable'>) {
  if (e.status === 'SOLD_OUT') return 'No seats left';
  if (e.status === 'ENDED') return 'Booking closed';
  return `${plural(e.seatsAvailable, 'seat')} left`;
}

/** An event rendered as a ticket: poster above the tear line, stub below. */
export const EventCard = forwardRef<HTMLElement, { event: EventItem; index?: number }>(({ event, index = 0 }, ref) => {
  const d = dateParts(event.startsAt);
  const blocked = bookingBlockReason(event);
  const reasonId = `why-${event.id}`;
  return (
    <motion.article
      ref={ref}
      layout
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6, rotate: index % 2 ? 0.4 : -0.4 }}
      className="group relative flex flex-col drop-shadow-[0_18px_30px_rgb(var(--shadow)/0.16)]"
      aria-labelledby={`title-${event.id}`}
    >
      <div className="notch-b relative">
        <Poster
          src={event.imageUrl}
          alt={`${event.name} at ${place(event)}`}
          code={event.eventCode}
          category={event.category}
          width={560}
          priority={index < 2}
          className="aspect-[4/3] rounded-t-[22px]"
          imgClassName="transition-transform duration-700 ease-[var(--ease-stage)] group-hover:scale-[1.06]"
        />
        <span className="absolute left-4 top-4 rounded-full bg-canvas/75 px-3 py-1 text-[13px] font-semibold text-fg backdrop-blur-md">
          {CATEGORY_LABEL[event.category]}
        </span>
        <span className="absolute right-4 top-4 rounded-full bg-fg px-3 py-1 font-display text-lg font-extrabold leading-tight text-canvas">
          {formatINR(event.ticketPrice)}
        </span>
      </div>

      <div className="notch-t relative flex flex-1 flex-col rounded-b-[22px] bg-surface px-5 pb-5 pt-5 ring-1 ring-inset ring-line/50 transition-colors group-hover:ring-brand/60">
        <div className="perforation absolute inset-x-5 top-0" aria-hidden />
        <div className="flex gap-4">
          <div className="w-14 shrink-0 text-center" aria-hidden>
            <div className="font-display text-[44px] font-black leading-[0.85] text-brand">{d.day}</div>
            <div className="font-display text-lg font-bold uppercase text-fg">{d.month}</div>
          </div>
          <div className="min-w-0">
            <h3 id={`title-${event.id}`} className="break-words font-display text-[26px] font-extrabold uppercase leading-[0.95]">
              <Link to={`/events/${event.id}`} className="outline-none after:absolute after:inset-0 after:rounded-[22px] focus-visible:after:outline focus-visible:after:outline-[2.5px] focus-visible:after:outline-[var(--focus)]">
                {event.name}
              </Link>
            </h3>
            <p className="mt-2 text-sm text-muted">
              <time dateTime={event.startsAt}>
                {/* The big day/month above is decorative; this carries the full date, year included. */}
                {d.weekday}, {formatDate(event.startsAt)}, {d.time}
              </time>
            </p>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{place(event)}</span>
            </p>
          </div>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            <StatusTag status={event.status} />
            <p className="mt-0.5 text-sm text-muted">{availabilityLine(event)}</p>
          </div>
          <div className="relative z-10 flex flex-col items-end">
            {blocked ? (
              <>
                <Button size="sm" disabled aria-describedby={reasonId}>Book tickets</Button>
                <span id={reasonId} className="sr-only">{blocked}</span>
              </>
            ) : (
              <Button asChild size="sm">
                <Link to={`/events/${event.id}?book=1`} aria-label={`Book tickets for ${event.name}`}>Book tickets</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </motion.article>
  );
});
EventCard.displayName = 'EventCard';

export function EventCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col">
      <div className="aspect-[4/3] animate-pulse rounded-t-[22px] bg-raised" />
      <div className="space-y-3 rounded-b-[22px] bg-surface p-5">
        <div className="h-7 w-3/4 animate-pulse rounded bg-raised" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-raised" />
        <div className="h-9 w-full animate-pulse rounded bg-raised" />
      </div>
    </div>
  );
}
