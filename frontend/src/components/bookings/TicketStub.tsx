import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { MapPin } from 'lucide-react';
import type { Booking } from '@/types/api';
import { CATEGORY_LABEL, dateParts, formatDate, formatINR, formatTime, place, plural } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Poster } from '@/components/events/Poster';

export function bookingState(b: Booking): { label: string; cls: string } {
  if (b.status === 'CANCELLED') return { label: 'Cancelled', cls: 'bg-bad/15 text-bad ring-bad/40' };
  if (b.event.hasStarted) return { label: 'Past event', cls: 'bg-fg/10 text-muted ring-line' };
  return { label: 'Confirmed', cls: 'bg-ok/15 text-ok ring-ok/40' };
}

/** A booking as a horizontal ticket: event on the left, tear line, stub with reference on the right. */
export function TicketStub({ booking, actions, large, linkTitle = true }: { booking: Booking; actions?: ReactNode; large?: boolean; linkTitle?: boolean }) {
  const d = dateParts(booking.event.startsAt);
  const state = bookingState(booking);
  const cancelled = booking.status === 'CANCELLED';
  return (
    <div className={cn('grid drop-shadow-[0_18px_30px_rgb(var(--shadow)/0.14)] sm:grid-cols-[1fr_auto]', cancelled && 'opacity-75')}>
      <div className="notch-b sm:notch-r flex overflow-hidden rounded-t-[22px] bg-surface sm:rounded-l-[22px] sm:rounded-tr-none">
        <Poster src={booking.event.imageUrl} alt="" code={booking.event.eventCode} category={booking.event.category} width={360} className={cn('hidden shrink-0 sm:block', large ? 'w-56' : 'w-40')} />
        <div className="min-w-0 flex-1 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded-full px-2.5 py-0.5 text-[13px] font-bold ring-1', state.cls)}>{state.label}</span>
            <span className="text-sm text-muted">{CATEGORY_LABEL[booking.event.category]}</span>
          </div>
          <h3 className={cn('mt-3 font-display font-extrabold uppercase leading-[0.95]', large ? 'text-[clamp(2.25rem,5vw,3.25rem)]' : 'text-3xl', cancelled && 'line-through decoration-2')}>
            {linkTitle ? <Link to={`/bookings/${booking.id}`} className="hover:text-brand">{booking.event.name}</Link> : booking.event.name}
          </h3>
          <p className="mt-2 text-[15px] text-muted">
            <time dateTime={booking.event.startsAt}>{formatDate(booking.event.startsAt, { weekday: 'short' })}, {formatTime(booking.event.startsAt)} IST</time>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted"><MapPin className="size-4 shrink-0" aria-hidden />{place(booking.event)}</p>
          {actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
      <div className="notch-t sm:notch-l relative flex items-center justify-between gap-6 rounded-b-[22px] bg-fg px-6 py-5 text-canvas sm:w-56 sm:flex-col sm:items-start sm:rounded-r-[22px] sm:rounded-bl-none sm:py-6">
        <div className="perforation absolute inset-x-5 top-0 sm:hidden" style={{ backgroundImage: 'linear-gradient(to right, rgb(35 27 21 / .35) 50%, transparent 0)' }} aria-hidden />
        <div className="perforation-v absolute inset-y-5 left-0 hidden sm:block" style={{ backgroundImage: 'linear-gradient(to bottom, rgb(35 27 21 / .35) 50%, transparent 0)' }} aria-hidden />
        <div>
          <div className="text-[13px] font-semibold opacity-75">Booking reference</div>
          <div className="font-display text-2xl font-black tracking-wide">{booking.bookingReference}</div>
        </div>
        <div className="text-right sm:text-left">
          <div className="font-display text-4xl font-black leading-none" aria-hidden>{d.day} <span className="text-2xl">{d.month}</span></div>
          <div className="mt-2 text-sm font-semibold opacity-70">{plural(booking.tickets, 'ticket')}</div>
          <div className="font-display text-2xl font-black">{formatINR(booking.totalPrice)}</div>
        </div>
      </div>
    </div>
  );
}
