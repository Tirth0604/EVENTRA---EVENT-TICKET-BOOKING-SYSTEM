import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Tabs } from 'radix-ui';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, RotateCcw, Ticket } from 'lucide-react';
import { bookingsApi } from '@/api/endpoints';
import { TicketStub } from '@/components/bookings/TicketStub';
import { Button } from '@/components/ui/button';
import { EmptyState, PageHeading, Skeleton } from '@/components/ui/misc';
import { CancelBookingDialog } from '@/features/bookings/CancelBookingDialog';
import type { Booking } from '@/types/api';
import { cn } from '@/lib/cn';

const TABS = [
  { value: 'upcoming', label: 'Upcoming', empty: 'No upcoming bookings', body: 'Find something on and your tickets will show up here.' },
  { value: 'past', label: 'Past', empty: 'No past events yet', body: 'Events you’ve booked appear here once they’ve happened.' },
  { value: 'cancelled', label: 'Cancelled', empty: 'Nothing cancelled', body: 'Bookings you cancel stay here for your records.' },
] as const;
const LIMIT = 8;

export default function BookingsPage() {
  const [params, setParams] = useSearchParams();
  const scope = (params.get('tab') ?? 'upcoming') as (typeof TABS)[number]['value'];
  const page = Number(params.get('page') ?? 1) || 1;
  const [toCancel, setToCancel] = useState<Booking | null>(null);

  const q = useQuery({
    queryKey: ['bookings', 'me', scope, page],
    queryFn: ({ signal }) => bookingsApi.mine({ scope, page, limit: LIMIT }, signal),
    placeholderData: keepPreviousData,
  });
  const tab = TABS.find((t) => t.value === scope) ?? TABS[0];

  return (
    <div className="mx-auto max-w-5xl px-5 pt-10 sm:px-8">
      <PageHeading title="My bookings" />
      <Tabs.Root value={scope} onValueChange={(v) => setParams(v === 'upcoming' ? {} : { tab: v })}>
        <Tabs.List aria-label="Booking status" className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line">
          {TABS.map((t) => (
            <Tabs.Trigger key={t.value} value={t.value} className={cn('relative rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors sm:px-5', scope === t.value ? 'text-brand-ink' : 'text-muted hover:text-fg')}>
              {scope === t.value && <motion.span layoutId="booking-tab" className="absolute inset-0 rounded-full bg-brand" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span className="relative">{t.label}</span>
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {TABS.map((t) => (
          <Tabs.Content key={t.value} value={t.value} className="mt-8 outline-none">
            {q.isPending ? (
              <div className="grid gap-6" role="status" aria-label="Loading bookings">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-[22px]" />)}</div>
            ) : q.isError ? (
              <EmptyState icon={<RotateCcw />} title="Couldn’t load bookings" body={(q.error as Error).message} action={<Button onClick={() => q.refetch()}>Try again</Button>} />
            ) : q.data.items.length === 0 ? (
              <EmptyState icon={<Ticket />} title={tab.empty} body={tab.body} action={scope === 'upcoming' ? <Button asChild><Link to="/events">Explore events</Link></Button> : undefined} />
            ) : (
              <ul className="grid gap-6">
                <AnimatePresence initial={false}>
                  {q.data.items.map((b, i) => (
                    <motion.li key={b.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ delay: i * 0.04 }}>
                      <TicketStub
                        booking={b}
                        actions={
                          <>
                            <Button asChild size="sm" variant="secondary"><Link to={`/bookings/${b.id}`}>View details</Link></Button>
                            {b.canCancel ? (
                              <Button size="sm" variant="ghost" className="text-bad hover:bg-bad/10" onClick={() => setToCancel(b)}>Cancel booking</Button>
                            ) : b.status === 'CONFIRMED' ? (
                              <span className="self-center text-sm text-muted">Cancellation closed: the event has started</span>
                            ) : null}
                          </>
                        }
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {q.data && q.data.pagination.totalPages > 1 && (
              <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
                <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setParams({ ...(scope !== 'upcoming' && { tab: scope }), page: String(page - 1) })} aria-label="Previous page"><ChevronLeft /></Button>
                <span className="font-semibold">Page {page} of {q.data.pagination.totalPages}</span>
                <Button variant="secondary" size="icon" disabled={page >= q.data.pagination.totalPages} onClick={() => setParams({ ...(scope !== 'upcoming' && { tab: scope }), page: String(page + 1) })} aria-label="Next page"><ChevronRight /></Button>
              </nav>
            )}
          </Tabs.Content>
        ))}
      </Tabs.Root>
      <CancelBookingDialog booking={toCancel} onClose={() => setToCancel(null)} />
    </div>
  );
}
