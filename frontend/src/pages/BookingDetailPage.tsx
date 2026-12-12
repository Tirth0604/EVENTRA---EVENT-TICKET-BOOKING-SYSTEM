import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarPlus } from 'lucide-react';
import { bookingsApi } from '@/api/endpoints';
import { TicketStub } from '@/components/bookings/TicketStub';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { LoadError } from '@/components/ui/LoadError';
import { CancelBookingDialog } from '@/features/bookings/CancelBookingDialog';
import { ASSUMED_HOURS, downloadIcs } from '@/lib/calendar';
import { formatDateTime, formatINR } from '@/lib/format';

export default function BookingDetailPage() {
  const { id = '' } = useParams();
  const [cancelOpen, setCancelOpen] = useState(false);
  const q = useQuery({ queryKey: ['booking', id], queryFn: ({ signal }) => bookingsApi.get(id, signal) });

  if (q.isPending) return <div className="mx-auto max-w-4xl px-5 py-16"><Skeleton className="h-64 rounded-[22px]" /></div>;
  if (q.isError) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-20">
        <LoadError error={q.error} thing="booking" notFoundBody="This booking doesn’t exist or belongs to another account." back={{ to: '/bookings', label: 'Go to my bookings' }} onRetry={() => q.refetch()} retrying={q.isFetching} />
      </div>
    );
  }
  const b = q.data.booking;
  return (
    <div className="mx-auto max-w-4xl px-5 pt-10 sm:px-8">
      <Link to="/bookings" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> My bookings
      </Link>
      <TicketStub booking={b} large linkTitle={false} />
      <dl className="mt-10 grid gap-x-10 gap-y-5 rounded-[22px] bg-surface p-6 ring-1 ring-line sm:grid-cols-2">
        <Row label="Status">{b.status === 'CANCELLED' ? 'Cancelled' : 'Confirmed'}</Row>
        <Row label="Booked on">{formatDateTime(b.bookedAt)}</Row>
        {b.cancelledAt && <Row label="Cancelled on">{formatDateTime(b.cancelledAt)}</Row>}
        <Row label="Event code">{b.event.eventCode}</Row>
        <Row label="Price per ticket">{formatINR(b.unitTicketPrice)}</Row>
        <Row label="Total">{formatINR(b.totalPrice)} for {b.tickets}</Row>
      </dl>
      <div className="mt-8 flex flex-wrap gap-3">
        {!b.event.isDeleted && <Button asChild variant="secondary"><Link to={`/events/${b.event.id}`}>View event</Link></Button>}
        {b.status === 'CONFIRMED' && !b.event.hasStarted && (
          <Button variant="ghost" onClick={() => downloadIcs(b)} title={`Uses an assumed ${ASSUMED_HOURS}-hour duration; events don’t list an end time yet.`}><CalendarPlus /> Add to calendar</Button>
        )}
        {b.canCancel ? (
          <Button variant="danger" onClick={() => setCancelOpen(true)}>Cancel booking</Button>
        ) : b.status === 'CONFIRMED' ? (
          <p className="self-center text-sm text-muted">This booking can’t be cancelled because the event has started.</p>
        ) : null}
      </div>
      <CancelBookingDialog booking={cancelOpen ? b : null} onClose={() => setCancelOpen(false)} />
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold">{children}</dd>
    </div>
  );
}
