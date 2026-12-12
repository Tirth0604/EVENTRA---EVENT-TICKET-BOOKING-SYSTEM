import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { CalendarPlus } from 'lucide-react';
import { adminApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { CATEGORY_LABEL, formatINR } from '@/lib/format';
import type { AdminStats } from '@/types/api';

export default function AdminDashboard() {
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: ({ signal }) => adminApi.stats(signal), refetchInterval: 60_000 });

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(2.75rem,5vw,4.25rem)] uppercase">Overview</h1>
        <Button asChild><Link to="/admin/events/new"><CalendarPlus /> Create event</Link></Button>
      </header>
      {q.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4" role="status" aria-label="Loading statistics">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-32 rounded-[22px]" />)}
        </div>
      ) : q.isError ? (
        <EmptyState title="Couldn’t load statistics" body={(q.error as Error).message} action={<Button onClick={() => q.refetch()}>Try again</Button>} />
      ) : (
        <Dashboard s={q.data} />
      )}
    </div>
  );
}

function Dashboard({ s }: { s: AdminStats }) {
  return (
    <>
      {/* Headline figure + supporting tiles */}
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="relative overflow-hidden rounded-[22px] bg-brand p-7 text-brand-ink">
          <p className="font-semibold opacity-80">Confirmed booking value</p>
          <p className="mt-2 font-display text-[clamp(3.5rem,7vw,6rem)] font-black leading-none"><Counter value={s.confirmedBookingValue} format={formatINR} /></p>
          <p className="mt-3 max-w-md text-[15px] opacity-80">
            Value of {s.confirmedTickets.toLocaleString('en-IN')} confirmed tickets across {s.confirmedBookings.toLocaleString('en-IN')} bookings. Not collected revenue: Eventra doesn’t process payments.
          </p>
        </div>
        <div className="rounded-[22px] bg-surface p-7 ring-1 ring-line">
          <p className="font-semibold text-muted">Upcoming capacity sold</p>
          <p className="mt-2 font-display text-7xl font-black leading-none"><Counter value={Math.round(s.utilization * 100)} format={(n) => `${n}%`} /></p>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-raised" role="meter" aria-label="Upcoming capacity sold" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.utilization * 100)}>
            <motion.div className="h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${s.utilization * 100}%` }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <p className="mt-3 text-sm text-muted">{s.availableSeats.toLocaleString('en-IN')} of {s.upcomingCapacity.toLocaleString('en-IN')} seats still available</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-6">
        {[
          ['Total events', s.totalEvents],
          ['Upcoming', s.upcomingEvents],
          ['Past', s.pastEvents],
          ['Sold out', s.soldOutEvents],
          ['Tickets confirmed', s.confirmedTickets],
          ['Cancelled bookings', s.cancelledBookings],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[18px] bg-surface p-5 ring-1 ring-line">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 font-display text-4xl font-black"><Counter value={value as number} /></dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard title="Tickets booked per day" subtitle="Confirmed bookings, last 14 days (IST)">
          <DailyBars data={fillDays(s.bookingsByDay)} />
        </ChartCard>
        <ChartCard title="Tickets by category" subtitle="Confirmed tickets across all events">
          <CategoryBars data={s.ticketsByCategory} />
        </ChartCard>
      </div>
    </>
  );
}

/** Animates between values only when the data changes. */
function Counter({ value, format = (n: number) => n.toLocaleString('en-IN') }: { value: number; format?: (n: number) => string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
    return c.stop;
  }, [value, mv]);
  return (
    <>
      <motion.span aria-hidden>{text}</motion.span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[22px] bg-surface p-6 ring-1 ring-line" aria-label={title}>
      <h2 className="font-sans text-lg font-bold">{title}</h2>
      <p className="text-sm text-muted">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function fillDays(rows: AdminStats['bookingsByDay']) {
  const map = new Map(rows.map((r) => [r.day, r]));
  const out = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() + 5.5 * 3600_000 - i * 86400_000).toISOString().slice(0, 10);
    out.push({ day: d, tickets: map.get(d)?.tickets ?? 0, bookings: map.get(d)?.bookings ?? 0 });
  }
  return out;
}

function DailyBars({ data }: { data: { day: string; tickets: number; bookings: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.tickets));
  const label = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return (
    <figure>
      <div className="relative flex h-48 items-end gap-[2px] border-b border-line" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <button
            key={d.day}
            type="button"
            className="group relative flex h-full flex-1 items-end focus-visible:outline-offset-0"
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={`${label(d.day)}: ${d.tickets} tickets in ${d.bookings} bookings`}
          >
            <motion.span
              className="block w-full rounded-t-[4px] bg-brand"
              style={{ opacity: hover === null || hover === i ? 1 : 0.45 }}
              initial={{ height: 0 }}
              animate={{ height: `${(d.tickets / max) * 100}%` }}
              transition={{ duration: 0.6, delay: i * 0.025, ease: [0.22, 1, 0.36, 1] }}
            />
            {hover === i && (
              <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-fg px-3 py-1.5 text-sm font-semibold text-canvas shadow-lg">
                {label(d.day)}: {d.tickets} tickets
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-sm text-muted" aria-hidden>
        <span>{label(data[0]!.day)}</span>
        <span>Peak {max.toLocaleString('en-IN')} tickets</span>
        <span>{label(data[data.length - 1]!.day)}</span>
      </div>
      <DataTable caption="Tickets booked per day" head={['Day', 'Tickets', 'Bookings']} rows={data.map((d) => [label(d.day), d.tickets, d.bookings])} />
    </figure>
  );
}

function CategoryBars({ data }: { data: AdminStats['ticketsByCategory'] }) {
  const max = Math.max(1, ...data.map((d) => d.tickets));
  if (data.length === 0) return <p className="text-muted">No events yet.</p>;
  return (
    <figure>
      <ul className="grid gap-3">
        {data.map((d, i) => (
          <li key={d.category} className="grid grid-cols-[110px_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-muted">{CATEGORY_LABEL[d.category]}</span>
            <span className="h-3 overflow-hidden rounded-full bg-raised">
              <motion.span className="block h-full rounded-full bg-brand" initial={{ width: 0 }} animate={{ width: `${(d.tickets / max) * 100}%` }} transition={{ duration: 0.7, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }} />
            </span>
            <span className="w-12 text-right font-semibold tabular-nums">{d.tickets.toLocaleString('en-IN')}</span>
          </li>
        ))}
      </ul>
      <DataTable caption="Tickets by category" head={['Category', 'Tickets']} rows={data.map((d) => [CATEGORY_LABEL[d.category], d.tickets])} />
    </figure>
  );
}

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-muted hover:text-fg">Show as table</summary>
      <table className="mt-3 w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} className="border-b border-line py-1.5 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line/50 py-1.5 tabular-nums">{c}</td>)}</tr>)}</tbody>
      </table>
    </details>
  );
}
