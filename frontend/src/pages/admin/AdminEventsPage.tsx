import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowUp, CalendarPlus, ChevronLeft, ChevronRight, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { adminApi, eventsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/field';
import { EmptyState, Skeleton, StatusTag } from '@/components/ui/misc';
import { useDebounced } from '@/hooks/useDebounced';
import { CATEGORIES, CATEGORY_LABEL, formatDate, formatINR, formatTime, place, plural } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { AdminEventItem } from '@/types/api';

type SortField = 'startsAt' | 'name' | 'ticketPrice' | 'seatsAvailable';
const MAX_SEATS = 1_000_000;

export default function AdminEventsPage() {
  const [params, setParams] = useSearchParams();
  // The search lives in the URL (survives reload, back and sharing); the box just edits it.
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const debounced = useDebounced(search, 350);
  useEffect(() => setSearch(q), [q]);
  const status = params.get('status') ?? 'all';
  const category = params.get('category') ?? '';
  const sortBy = (params.get('sortBy') ?? 'startsAt') as SortField;
  const sortOrder = (params.get('sortOrder') ?? 'desc') as 'asc' | 'desc';
  const page = Number(params.get('page') ?? 1) || 1;
  const [seatsFor, setSeatsFor] = useState<AdminEventItem | null>(null);
  const [deleting, setDeleting] = useState<AdminEventItem | null>(null);

  // flushSync: see EventsPage; not allowed from effects.
  const set = (patch: Record<string, string | null>, sync = true) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) n.set(k, v);
      else n.delete(k);
    }
    if (!('page' in patch)) n.delete('page');
    setParams(n, { replace: true, flushSync: sync });
  };

  useEffect(() => {
    if (debounced.trim() !== q) set({ q: debounced.trim() || null }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const query = useQuery({
    queryKey: ['admin', 'events', { q, status, category, sortBy, sortOrder, page }],
    queryFn: ({ signal }) => adminApi.events({ q: q || undefined, status, category: category || undefined, sortBy, sortOrder, page, limit: 12 }, signal),
    placeholderData: keepPreviousData,
  });

  const sortHeader = (field: SortField, label: string, className?: string) => {
    const on = sortBy === field;
    return (
      <th scope="col" className={cn('px-4 py-3 font-semibold', className)} aria-sort={on ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button className="inline-flex items-center gap-1 hover:text-fg" onClick={() => set({ sortBy: field, sortOrder: on && sortOrder === 'asc' ? 'desc' : 'asc' })}>
          {label}
          {on ? (sortOrder === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />) : null}
        </button>
      </th>
    );
  };

  const items = query.data?.items ?? [];

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(2.75rem,5vw,4.25rem)] uppercase">Manage events</h1>
        <Button asChild><Link to="/admin/events/new"><CalendarPlus /> Create event</Link></Button>
      </header>

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_200px]">
        <label className="relative">
          <span className="sr-only">Search by name, venue or code</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, venue or code"
            className="h-12 w-full rounded-xl bg-raised pl-11 pr-4 ring-1 ring-inset ring-line focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </label>
        <SelectField label="Status" hideLabel value={status} onChange={(e) => set({ status: e.target.value === 'all' ? null : e.target.value })}>
          <option value="all">All events</option>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
        </SelectField>
        <SelectField label="Category" hideLabel value={category} onChange={(e) => set({ category: e.target.value || null })}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </SelectField>
      </div>

      {query.isPending ? (
        <div className="grid gap-2" role="status" aria-label="Loading events">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : query.isError ? (
        <EmptyState title="Couldn’t load events" body={(query.error as Error).message} action={<Button onClick={() => query.refetch()}>Try again</Button>} />
      ) : items.length === 0 ? (
        <EmptyState
          title={q || category || status !== 'all' ? 'No events match' : 'No events yet'}
          body={q || category || status !== 'all' ? 'Try a different search or filter.' : 'Create your first event to start selling tickets.'}
          action={<Button asChild><Link to="/admin/events/new">Create event</Link></Button>}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className={cn('hidden overflow-x-auto rounded-[22px] bg-surface ring-1 ring-line lg:block', query.isPlaceholderData && 'opacity-60')}>
            <table className="w-full min-w-[1000px] text-left text-[15px]">
              <thead className="border-b border-line text-sm text-muted">
                <tr>
                  {sortHeader('name', 'Event')}
                  <th scope="col" className="px-4 py-3 font-semibold">Category</th>
                  {sortHeader('startsAt', 'Date')}
                  {sortHeader('ticketPrice', 'Price', 'text-right')}
                  {sortHeader('seatsAvailable', 'Seats', 'text-right')}
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {items.map((e, i) => (
                    <motion.tr key={e.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: i * 0.02 }} className="border-b border-line/60 last:border-0 hover:bg-raised/60">
                      <td className="max-w-[280px] px-4 py-3">
                        <div className="truncate font-semibold">{e.name}</div>
                        <div className="truncate text-sm text-muted">{e.eventCode} · {place(e)}</div>
                      </td>
                      <td className="px-4 py-3 text-muted">{CATEGORY_LABEL[e.category]}</td>
                      <td className="whitespace-nowrap px-4 py-3">{formatDate(e.startsAt)}<div className="text-sm text-muted">{formatTime(e.startsAt)}</div></td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatINR(e.ticketPrice)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {e.seatsAvailable.toLocaleString('en-IN')}<span className="text-muted"> / {e.totalSeats.toLocaleString('en-IN')}</span>
                        <div className="text-sm text-muted">{plural(e.confirmedTickets, 'sold', 'sold')}</div>
                      </td>
                      <td className="px-4 py-3"><StatusTag status={e.status} /></td>
                      <td className="px-4 py-3"><RowActions e={e} onSeats={setSeatsFor} onDelete={setDeleting} /></td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="grid grid-cols-1 gap-3 lg:hidden">
            {items.map((e) => (
              <li key={e.id} className="min-w-0 rounded-[18px] bg-surface p-4 ring-1 ring-line">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{e.name}</p>
                    <p className="text-sm text-muted">{e.eventCode} · {formatDate(e.startsAt)}, {formatTime(e.startsAt)}</p>
                  </div>
                  <StatusTag status={e.status} className="shrink-0" />
                </div>
                <p className="mt-2 text-sm text-muted">{formatINR(e.ticketPrice)} · {e.seatsAvailable.toLocaleString('en-IN')} of {e.totalSeats.toLocaleString('en-IN')} seats left</p>
                <div className="mt-3"><RowActions e={e} onSeats={setSeatsFor} onDelete={setDeleting} /></div>
              </li>
            ))}
          </ul>

          {query.data && query.data.pagination.totalPages > 1 && (
            <nav aria-label="Pagination" className="mt-6 flex items-center justify-between">
              <p className="text-sm text-muted">{plural(query.data.pagination.total, 'event')}</p>
              <div className="flex items-center gap-3">
                <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })} aria-label="Previous page"><ChevronLeft /></Button>
                <span className="text-sm font-semibold">Page {page} of {query.data.pagination.totalPages}</span>
                <Button variant="secondary" size="icon" disabled={page >= query.data.pagination.totalPages} onClick={() => set({ page: String(page + 1) })} aria-label="Next page"><ChevronRight /></Button>
              </div>
            </nav>
          )}
        </>
      )}

      <AddSeatsDialog event={seatsFor} onClose={() => setSeatsFor(null)} />
      <DeleteEventDialog event={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function RowActions({ e, onSeats, onDelete }: { e: AdminEventItem; onSeats: (e: AdminEventItem) => void; onDelete: (e: AdminEventItem) => void }) {
  return (
    <div className="flex justify-end gap-1">
      <Button asChild variant="ghost" size="icon" aria-label={`View ${e.name}`} title="View"><Link to={`/events/${e.id}`}><Eye /></Link></Button>
      <Button asChild variant="ghost" size="icon" aria-label={`Edit ${e.name}`} title="Edit"><Link to={`/admin/events/${e.id}/edit`}><Pencil /></Link></Button>
      <Button variant="ghost" size="icon" aria-label={`Add seats to ${e.name}`} title="Add seats" onClick={() => onSeats(e)}><Plus /></Button>
      <Button variant="ghost" size="icon" className="text-bad hover:bg-bad/10" aria-label={`Delete ${e.name}`} title="Delete" onClick={() => onDelete(e)}><Trash2 /></Button>
    </div>
  );
}

export function AddSeatsDialog({ event, onClose }: { event: AdminEventItem | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [value, setValue] = useState('50');
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && !!event && event.totalSeats + n <= MAX_SEATS;
  const m = useMutation({
    mutationFn: () => eventsApi.addSeats(event!.id, n),
    onSuccess: ({ event: updated }) => {
      toast.success(`${plural(n, 'seat')} added`, { description: `${updated.name} now has ${updated.seatsAvailable.toLocaleString('en-IN')} available.` });
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['event', updated.id] });
      onClose();
    },
    onError: (e) => toast.error('Couldn’t add seats', { description: e instanceof ApiError ? e.message : 'Please try again.' }),
  });

  return (
    <Modal open={!!event} onOpenChange={(o) => !o && onClose()} title="Add seats" description={event?.name}>
      {event && (
        <form onSubmit={(e) => { e.preventDefault(); if (valid) m.mutate(); }}>
          <TextField
            label="Seats to add"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={value !== '' && !valid ? `Enter a whole number from 1 to ${(MAX_SEATS - event.totalSeats).toLocaleString('en-IN')}.` : undefined}
            autoFocus
          />
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <Preview label="Total seats" from={event.totalSeats} to={valid ? event.totalSeats + n : null} />
            <Preview label="Available seats" from={event.seatsAvailable} to={valid ? event.seatsAvailable + n : null} />
          </dl>
          <Button type="submit" size="lg" className="mt-6 w-full" disabled={!valid} loading={m.isPending}>
            {valid ? `Add ${plural(n, 'seat')}` : 'Add seats'}
          </Button>
        </form>
      )}
    </Modal>
  );
}

function Preview({ label, from, to }: { label: string; from: number; to: number | null }) {
  return (
    <div className="rounded-xl bg-raised p-4">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl font-black">
        {from.toLocaleString('en-IN')}
        {to !== null && <span className="text-ok"> → {to.toLocaleString('en-IN')}</span>}
      </dd>
    </div>
  );
}

export function DeleteEventDialog({ event, onClose, onDeleted }: { event: AdminEventItem | { id: string; name: string } | null; onClose: () => void; onDeleted?: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => eventsApi.remove(event!.id),
    onSuccess: () => {
      toast.success('Event deleted', { description: event?.name });
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
      setError(null);
      onClose();
      onDeleted?.();
    },
    // The UI only changes after the server agrees; a rejection is shown in place.
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Couldn’t delete the event. Please try again.'),
  });
  return (
    <ConfirmDialog
      open={!!event}
      onOpenChange={(o) => { if (!o) { setError(null); onClose(); } }}
      title="Delete this event?"
      description={<>This removes <strong className="text-fg">{event?.name}</strong> from discovery. Events with confirmed bookings can’t be deleted.</>}
      cancelLabel="Keep event"
      confirmLabel="Delete event"
      destructive
      loading={m.isPending}
      onConfirm={() => m.mutate()}
    >
      {error && <p role="alert" className="mt-4 rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{error}</p>}
    </ConfirmDialog>
  );
}
