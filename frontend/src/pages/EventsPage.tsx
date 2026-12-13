import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarSearch, ChevronLeft, ChevronRight, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { ApiError } from '@/api/client';
import { eventsApi, type EventFilters } from '@/api/endpoints';
import { EventCard, EventCardSkeleton } from '@/components/events/EventCard';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { Modal } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/misc';
import { useSession } from '@/features/auth/session';
import { useDebounced } from '@/hooks/useDebounced';
import { CATEGORIES, CATEGORY_LABEL, formatDate, plural, rupeesToPaise } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { Category } from '@/types/api';

const SORTS = {
  'startsAt:asc': 'Soonest first',
  'startsAt:desc': 'Latest first',
  'ticketPrice:asc': 'Price: low to high',
  'ticketPrice:desc': 'Price: high to low',
  'seatsAvailable:asc': 'Fewest seats left',
  'name:asc': 'Name A–Z',
} as const;
type SortKey = keyof typeof SORTS;
const PAGE_SIZE = 12;

/** A real calendar date in YYYY-MM-DD (rejects 2027-02-30, which Date would roll over). */
export function isCalendarDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
const isPrice = (v: string) => /^\d+(\.\d{1,2})?$/.test(v);

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function EventsPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);

  // ---- URL is the single source of truth for filters (bookmarkable, back/forward friendly)
  const urlQ = params.get('q') ?? '';
  // Hand-edited or stale URLs fall back to defaults instead of producing an API error.
  const rawCategory = params.get('category')?.toUpperCase() ?? '';
  const category = ((CATEGORIES as string[]).includes(rawCategory) ? rawCategory : '') as Category | '';
  const city = params.get('city') ?? '';
  const onlyAvailable = params.get('available') === 'true';
  // Links can be hand-edited or stale: ignore values we can't use, and say which.
  const ignored: string[] = [];
  const checked = (key: string, label: string, ok: (v: string) => boolean) => {
    const v = params.get(key) ?? '';
    if (v && !ok(v)) {
      ignored.push(label);
      return '';
    }
    return v;
  };
  const startDate = checked('startDate', 'start date', isCalendarDate);
  const endDate = checked('endDate', 'end date', isCalendarDate);
  const minPrice = checked('minPrice', 'minimum price', isPrice);
  const maxPrice = checked('maxPrice', 'maximum price', isPrice);
  const rawSort = params.get('sort') ?? '';
  const sort: SortKey = rawSort in SORTS ? (rawSort as SortKey) : 'startsAt:asc';
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);

  // flushSync: apply the URL change before the next click, so a quick second filter never
  // builds on stale params (and controlled inputs don't snap back). Not allowed inside effects.
  const update = (patch: Record<string, string | null>, resetPage = true, sync = true) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: true, flushSync: sync });
  };

  // Debounced search box → URL
  const [search, setSearch] = useState(urlQ);
  const debounced = useDebounced(search, 350);
  useEffect(() => setSearch(urlQ), [urlQ]);
  useEffect(() => {
    if (debounced !== urlQ) update({ q: debounced.trim() || null }, true, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const localErrors = useMemo(() => {
    const e: string[] = [];
    if (startDate && endDate && startDate > endDate) e.push('The end date is before the start date.');
    if (minPrice && maxPrice && Number(minPrice) > Number(maxPrice)) e.push('The maximum price is lower than the minimum.');
    if ((minPrice && Number(minPrice) < 0) || (maxPrice && Number(maxPrice) < 0)) e.push('Prices can’t be negative.');
    return e;
  }, [startDate, endDate, minPrice, maxPrice]);

  const [sortBy, sortOrder] = sort.split(':') as [EventFilters['sortBy'], EventFilters['sortOrder']];
  const filters: EventFilters = {
    q: urlQ || undefined,
    category: category || undefined,
    city: city || undefined,
    available: onlyAvailable || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    minPrice: minPrice ? rupeesToPaise(Number(minPrice)) : undefined,
    maxPrice: maxPrice ? rupeesToPaise(Number(maxPrice)) : undefined,
    sortBy,
    sortOrder,
    page,
    limit: PAGE_SIZE,
  };

  // Query keys include every filter; TanStack aborts superseded requests via `signal`,
  // so a slow older response can never overwrite newer results.
  const query = useQuery({
    queryKey: ['events', 'search', filters],
    queryFn: ({ signal }) => eventsApi.search(filters, signal),
    placeholderData: keepPreviousData,
    enabled: localErrors.length === 0,
  });
  const cities = useQuery({ queryKey: ['events', 'cities'], queryFn: ({ signal }) => eventsApi.cities(signal), staleTime: 5 * 60_000 });

  const active = [
    urlQ && { key: 'q', label: `“${urlQ}”` },
    category && { key: 'category', label: CATEGORY_LABEL[category] },
    city && { key: 'city', label: `In ${city}` },
    onlyAvailable && { key: 'available', label: 'Seats available' },
    startDate && { key: 'startDate', label: `From ${formatDate(`${startDate}T12:00:00+05:30`)}` },
    endDate && { key: 'endDate', label: `Until ${formatDate(`${endDate}T12:00:00+05:30`)}` },
    minPrice && { key: 'minPrice', label: `Min ₹${Number(minPrice).toLocaleString('en-IN')}` },
    maxPrice && { key: 'maxPrice', label: `Max ₹${Number(maxPrice).toLocaleString('en-IN')}` },
  ].filter(Boolean) as { key: string; label: string }[];

  const clearAll = () => {
    setSearch('');
    setParams(new URLSearchParams(sort !== 'startsAt:asc' ? { sort } : {}), { replace: true, flushSync: true });
  };

  const data = query.data;
  const total = data?.pagination.total ?? 0;
  const noFilters = active.length === 0 && ignored.length === 0;

  const filterControls = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.2fr)]">
      <SelectField label="City" value={city} onChange={(e) => update({ city: e.target.value || null })}>
        <option value="">All cities</option>
        {/* keep a city from the URL selectable even if it has no upcoming events */}
        {city && !cities.data?.cities.some((c) => c.city.toLowerCase() === city.toLowerCase()) && <option value={city}>{city}</option>}
        {cities.data?.cities.map((c) => <option key={c.city} value={c.city}>{c.city} ({c.count})</option>)}
      </SelectField>
      <TextField label="From" type="date" value={startDate} onChange={(e) => update({ startDate: e.target.value || null })} />
      <TextField label="Until" type="date" value={endDate} min={startDate || undefined} onChange={(e) => update({ endDate: e.target.value || null })} />
      <TextField label="Min price (₹)" type="number" inputMode="numeric" min={0} step={50} placeholder="0" value={minPrice} onChange={(e) => update({ minPrice: e.target.value || null })} />
      <TextField label="Max price (₹)" type="number" inputMode="numeric" min={0} step={50} placeholder="Any" value={maxPrice} onChange={(e) => update({ maxPrice: e.target.value || null })} />
      <SelectField label="Sort by" value={sort} onChange={(e) => update({ sort: e.target.value === 'startsAt:asc' ? null : e.target.value })}>
        {Object.entries(SORTS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </SelectField>
      <label className="flex cursor-pointer items-center gap-3 text-[15px] font-semibold sm:col-span-2 lg:col-span-6">
        <input
          type="checkbox"
          checked={onlyAvailable}
          onChange={(e) => update({ available: e.target.checked ? 'true' : null })}
          className="size-5 cursor-pointer rounded accent-[var(--brand)]"
        />
        Only show events with seats left
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1400px] px-5 pt-10 sm:px-8">
      <header className="mb-8">
        <p className="text-lg text-muted">{greeting()}, {user?.name.split(' ')[0]}.</p>
        <h1 className="mt-1 text-[clamp(3rem,8vw,6.5rem)] uppercase">Upcoming events</h1>
      </header>

      {/* Search + filter trigger */}
      <div className="flex gap-3">
        <label className="relative flex-1">
          <span className="sr-only">Search events by name, venue or city</span>
          <Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by event, venue or city"
            className="h-14 w-full rounded-full bg-surface pl-14 pr-5 text-base text-fg ring-1 ring-inset ring-line placeholder:text-muted/80 focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </label>
        <Button variant="secondary" size="lg" className="lg:hidden" onClick={() => setSheetOpen(true)} aria-label={`Filters${active.length ? `, ${active.length} active` : ''}`}>
          <SlidersHorizontal />
          <span className="hidden sm:inline">Filters</span>
        </Button>
      </div>

      {/* Category chips */}
      <div className="scrollbar-none -mx-5 mt-5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Category">
        <div className="flex w-max gap-2">
          {(['', ...CATEGORIES] as const).map((c) => {
            const on = category === c;
            return (
              <button
                key={c || 'all'}
                type="button"
                aria-pressed={on}
                onClick={() => update({ category: c || null })}
                className={cn('relative rounded-full px-4 py-2 text-sm font-semibold transition-colors', on ? 'text-brand-ink' : 'text-muted ring-1 ring-inset ring-line hover:text-fg')}
              >
                {on && <motion.span layoutId="cat-chip" className="absolute inset-0 -z-0 rounded-full bg-brand" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="relative">{c ? CATEGORY_LABEL[c] : 'All'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop filters */}
      <div className="mt-5 hidden rounded-[22px] bg-surface p-5 ring-1 ring-line lg:block">{filterControls}</div>

      <Modal open={sheetOpen} onOpenChange={setSheetOpen} title="Filters" description="Narrow events by city, date, price and availability.">
        {filterControls}
        <div className="mt-6 flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={clearAll}>Clear all</Button>
          <Button className="flex-1" onClick={() => setSheetOpen(false)}>
            {query.isFetching ? 'Updating' : `Show ${plural(total, 'event')}`}
          </Button>
        </div>
      </Modal>

      {/* Status row: count + active filters */}
      <div className="mt-6 flex min-h-10 flex-wrap items-center gap-2" aria-live="polite">
        <p className="mr-2 font-semibold">
          {query.isPending ? 'Finding events' : localErrors.length ? 'Fix the filters to see results' : plural(total, 'event')}
          {query.isFetching && !query.isPending && <span className="ml-2 text-sm font-normal text-muted">Updating</span>}
        </p>
        <AnimatePresence initial={false}>
          {active.map((f) => (
            <motion.button
              layout
              key={f.key}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              type="button"
              onClick={() => (f.key === 'q' ? setSearch('') : update({ [f.key]: null }))}
              className="inline-flex items-center gap-1.5 rounded-full bg-raised py-1.5 pl-3 pr-2 text-sm font-semibold ring-1 ring-line hover:ring-brand"
              aria-label={`Remove filter ${f.label}`}
            >
              {f.label}
              <X className="size-3.5" aria-hidden />
            </motion.button>
          ))}
        </AnimatePresence>
        {!noFilters && (
          <button type="button" onClick={clearAll} className="ml-1 text-sm font-semibold text-brand underline-offset-4 hover:underline">
            Clear all filters
          </button>
        )}
      </div>

      {ignored.length > 0 && (
        <p role="status" aria-label="Ignored filters" className="mt-3 rounded-xl bg-sun-fg/10 px-4 py-3 text-sm font-semibold text-sun-fg ring-1 ring-sun-fg/40">
          This link had an invalid {ignored.join(' and ')}, so {ignored.length === 1 ? 'it was' : 'they were'} ignored.{' '}
          <button type="button" onClick={clearAll} className="underline underline-offset-4">Clear filters</button>
        </p>
      )}

      {localErrors.length > 0 && (
        <ul role="alert" className="mt-3 grid gap-1 text-sm font-semibold text-bad">
          {localErrors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      {/* Results */}
      <section aria-label="Results" className="mt-6">
        {query.isError && !data ? (
          <EmptyState
            icon={<RotateCcw />}
            title="Couldn’t load events"
            body={query.error instanceof ApiError ? query.error.message : 'The events service didn’t respond.'}
            action={<Button onClick={() => query.refetch()} loading={query.isFetching}>Try again</Button>}
          />
        ) : query.isPending && localErrors.length === 0 ? (
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" role="status" aria-label="Loading events">
            {Array.from({ length: 6 }, (_, i) => <EventCardSkeleton key={i} />)}
          </div>
        ) : data && data.items.length === 0 ? (
          noFilters ? (
            <EmptyState icon={<CalendarSearch />} title="Nothing on the calendar yet" body="There are no upcoming events right now. New events appear here as soon as organisers publish them." />
          ) : (
            <EmptyState
              icon={<Search />}
              title="No events match"
              body="Try a wider date range, a different category or fewer filters."
              action={<Button variant="secondary" onClick={clearAll}>Clear all filters</Button>}
            />
          )
        ) : data ? (
          <motion.div layout className={cn('grid grid-cols-1 gap-x-6 gap-y-10 transition-opacity sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4', query.isPlaceholderData && 'opacity-60')}>
            <AnimatePresence mode="popLayout">
              {data.items.map((e, i) => <EventCard key={e.id} event={e} index={i} />)}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </section>

      {data && data.pagination.totalPages > 1 && (
        <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-3">
          <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, false)} aria-label="Previous page">
            <ChevronLeft />
          </Button>
          <span className="min-w-28 text-center font-semibold">
            Page {page} of {data.pagination.totalPages}
          </span>
          <Button variant="secondary" size="icon" disabled={page >= data.pagination.totalPages} onClick={() => update({ page: String(page + 1) }, false)} aria-label="Next page">
            <ChevronRight />
          </Button>
        </nav>
      )}
    </div>
  );
}
