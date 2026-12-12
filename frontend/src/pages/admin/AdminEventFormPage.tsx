import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ImageOff, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { adminApi, eventsApi, type EventPayload } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, Skeleton, StatusTag } from '@/components/ui/misc';
import { CATEGORIES, CATEGORY_LABEL, formatDateTime, formatINR, isoToIstLocal, paiseToRupees, rupeesToPaise } from '@/lib/format';
import { eventFormSchema, type EventFormInput, type EventFormValues } from '@/schemas/event';
import type { AuditEntry, Category, EventItem } from '@/types/api';
import { AddSeatsDialog, DeleteEventDialog } from './AdminEventsPage';

export default function AdminEventFormPage() {
  const { id } = useParams();
  const q = useQuery({ queryKey: ['event', id], queryFn: ({ signal }) => eventsApi.get(id!, signal), enabled: !!id });
  if (!id) return <EventForm />;
  if (q.isPending) return <Skeleton className="h-[600px] rounded-[22px]" />;
  if (q.isError) return <EmptyState title="Event not found" body="It may have been deleted." action={<Button asChild><Link to="/admin/events">Back to events</Link></Button>} />;
  return <EventForm event={q.data.event} />;
}

function toDefaults(e?: EventItem): Partial<EventFormInput> {
  if (!e) return { category: 'CONCERT', ticketPrice: 499, totalSeats: 100, description: '', imageUrl: '' } as Partial<EventFormInput>;
  const local = isoToIstLocal(e.startsAt);
  return {
    eventCode: e.eventCode, name: e.name, venue: e.venue, city: e.city, category: e.category,
    date: local.slice(0, 10), time: local.slice(11, 16), ticketPrice: paiseToRupees(e.ticketPrice),
    description: e.description ?? '', imageUrl: e.imageUrl ?? '',
  };
}

function EventForm({ event }: { event?: EventItem }) {
  const mode = event ? 'edit' : 'create';
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [seatsOpen, setSeatsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const {
    register, handleSubmit, setError, control, formState: { errors, isSubmitting, isDirty },
  } = useForm<EventFormInput, unknown, EventFormValues>({ resolver: zodResolver(eventFormSchema(mode)), defaultValues: toDefaults(event) });
  const imageUrl = useWatch({ control, name: 'imageUrl' });
  const [imgOk, setImgOk] = useState(true);
  useEffect(() => setImgOk(true), [imageUrl]);

  // Unsaved edits are guarded on every route change (sidebar, header, back button) and on tab close.
  const done = useRef(false); // set once saved or deleted, so the redirect isn't blocked
  const blocker = useBlocker(({ currentLocation, nextLocation }) => isDirty && !done.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!isDirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [isDirty]);

  const leave = () => navigate('/admin/events');

  const onSubmit = async (v: EventFormValues) => {
    const payload: EventPayload = {
      eventCode: v.eventCode, name: v.name, venue: v.venue, city: v.city, category: v.category as Category,
      startsAt: `${v.date}T${v.time}:00+05:30`, ticketPrice: rupeesToPaise(v.ticketPrice),
      description: v.description || null, imageUrl: v.imageUrl || null,
      ...(mode === 'create' && { totalSeats: Number(v.totalSeats) }),
    };
    try {
      const res = event ? await eventsApi.update(event.id, payload) : await eventsApi.create(payload);
      void qc.invalidateQueries({ queryKey: ['admin'] });
      void qc.invalidateQueries({ queryKey: ['events'] });
      // Bookings embed event details (time, venue), so cached booking views must refresh too.
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: ['booking'] });
      qc.setQueryData(['event', res.event.id], res);
      toast.success(event ? 'Event updated' : 'Event created', { description: res.event.name });
      done.current = true;
      navigate('/admin/events', { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'DUPLICATE_EVENT_CODE') {
        setError('eventCode', { message: 'Another event already uses this code. Choose a different one.' });
      } else if (e instanceof ApiError && e.code === 'RESCHEDULE_NOT_ALLOWED') {
        setError('date', { message: e.message });
      } else if (e instanceof ApiError && e.code === 'VALIDATION_ERROR' && Array.isArray(e.details)) {
        for (const d of e.details as { field: string; message: string }[]) {
          const f = d.field === 'startsAt' ? 'date' : (d.field as keyof EventFormValues);
          setError(f, { message: d.message });
        }
      } else {
        setError('root', { message: e instanceof ApiError ? e.message : 'Saving failed. Please try again.' });
      }
    }
  };

  return (
    <div>
      <button onClick={leave} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Manage events
      </button>
      <h1 className="mb-8 text-[clamp(2.75rem,5vw,4.25rem)] uppercase">{event ? 'Edit event' : 'Create event'}</h1>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-8 xl:grid-cols-[1fr_380px]">
        <div className="grid gap-5 rounded-[22px] bg-surface p-6 ring-1 ring-line sm:p-8">
          {errors.root && <p role="alert" className="rounded-xl bg-bad/15 px-4 py-3 text-sm font-semibold text-bad ring-1 ring-bad/40">{errors.root.message}</p>}
          <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
            <TextField label="Event code" placeholder="NEON-NIGHTS" className="uppercase" error={errors.eventCode?.message} hint="Unique. Letters, numbers and dashes." {...register('eventCode')} />
            <TextField label="Event name" error={errors.name?.message} {...register('name')} />
          </div>
          <TextArea label="Description" rows={5} error={errors.description?.message} {...register('description')} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Venue" placeholder="NSCI Dome" error={errors.venue?.message} {...register('venue')} />
            <TextField label="City" placeholder="Mumbai" error={errors.city?.message} hint="Used for the city filter." {...register('city')} />
          </div>
          <SelectField label="Category" error={errors.category?.message} {...register('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </SelectField>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Date" type="date" error={errors.date?.message} hint="India Standard Time" {...register('date')} />
            <TextField label="Start time" type="time" error={errors.time?.message} {...register('time')} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Ticket price (₹)" type="number" inputMode="decimal" min={0} step="0.01" error={errors.ticketPrice?.message} hint="Use 0 for a free event." {...register('ticketPrice')} />
            {mode === 'create' ? (
              <TextField label="Total seats" type="number" inputMode="numeric" min={1} step={1} error={errors.totalSeats?.message as string | undefined} {...register('totalSeats')} />
            ) : (
              <div className="grid gap-1.5">
                <span className="text-sm font-semibold">Seats</span>
                <div className="flex h-12 items-center justify-between rounded-xl bg-raised px-4 ring-1 ring-line">
                  <span>{event!.seatsAvailable.toLocaleString('en-IN')} of {event!.totalSeats.toLocaleString('en-IN')} available</span>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setSeatsOpen(true)}><Plus /> Add seats</Button>
                </div>
                <span className="text-sm text-muted">Seats can only be added, so existing bookings stay valid.</span>
              </div>
            )}
          </div>
          <TextField label="Image URL" type="url" placeholder="https://images.unsplash.com/…" error={errors.imageUrl?.message} {...register('imageUrl')} />
        </div>

        <aside className="grid content-start gap-5">
          <div className="overflow-hidden rounded-[22px] bg-surface ring-1 ring-line">
            <div className="grid aspect-[4/3] place-items-center bg-raised">
              {imageUrl && imgOk ? (
                <img src={imageUrl} alt="Image preview" className="size-full object-cover" onError={() => setImgOk(false)} />
              ) : (
                <div className="grid place-items-center gap-2 text-center text-sm text-muted">
                  <ImageOff className="size-8" aria-hidden />
                  {imageUrl ? 'This image couldn’t be loaded.' : 'Add an image URL to preview it.'}
                </div>
              )}
            </div>
            {event && <div className="p-5"><StatusTag status={event.status} /></div>}
          </div>
          <Button type="submit" size="lg" loading={isSubmitting}>{event ? 'Save changes' : 'Create event'}</Button>
          <Button type="button" variant="secondary" onClick={leave}>Cancel</Button>
          {event && (
            <Button type="button" variant="ghost" className="text-bad hover:bg-bad/10" onClick={() => setDeleteOpen(true)}><Trash2 /> Delete event</Button>
          )}
        </aside>
      </form>

      {event && <ChangeHistory eventId={event.id} />}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(o) => { if (!o) blocker.reset?.(); }}
        title="Discard unsaved changes?"
        description="You have edits that haven’t been saved. Leaving now loses them."
        cancelLabel="Keep editing"
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />

      {event && (
        <>
          <AddSeatsDialog event={seatsOpen ? { ...event, confirmedTickets: 0, confirmedBookings: 0 } : null} onClose={() => setSeatsOpen(false)} />
          <DeleteEventDialog event={deleteOpen ? event : null} onClose={() => setDeleteOpen(false)} onDeleted={() => { done.current = true; navigate('/admin/events', { replace: true }); }} />
        </>
      )}
    </div>
  );
}

const ACTION_LABEL: Record<string, string> = {
  EVENT_CREATED: 'Created', EVENT_UPDATED: 'Updated', EVENT_DELETED: 'Deleted', SEATS_ADDED: 'Seats added',
};
const FIELD_LABEL: Record<string, string> = {
  eventCode: 'event code', name: 'name', venue: 'venue', city: 'city', category: 'category', startsAt: 'start time',
  ticketPrice: 'ticket price', totalSeats: 'total seats', seatsAvailable: 'seats available', description: 'description', imageUrl: 'image',
};

function showValue(field: string, v: unknown) {
  if (v === null || v === undefined || v === '') return 'none';
  if (field === 'ticketPrice' && typeof v === 'number') return formatINR(v);
  if (field === 'startsAt' && typeof v === 'string') return formatDateTime(v);
  if (field === 'description') return 'edited';
  return String(v);
}

/** Who changed what and when, newest first (from the server's audit log). */
function ChangeHistory({ eventId }: { eventId: string }) {
  const q = useQuery({ queryKey: ['admin', 'audit', eventId], queryFn: ({ signal }) => adminApi.audit(eventId, signal) });
  return (
    <section aria-labelledby="history-h" className="mt-10 rounded-[22px] bg-surface p-6 ring-1 ring-line sm:p-8">
      <h2 id="history-h" className="font-display text-3xl font-black uppercase">Change history</h2>
      {q.isPending ? (
        <Skeleton className="mt-4 h-20" />
      ) : q.isError ? (
        <p className="mt-4 text-muted">Couldn’t load the history. <button className="font-semibold underline" onClick={() => q.refetch()}>Try again</button></p>
      ) : q.data.entries.length === 0 ? (
        <p className="mt-4 text-muted">No recorded changes yet.</p>
      ) : (
        <ol className="mt-4 grid gap-4">
          {q.data.entries.map((e: AuditEntry) => (
            <li key={e.id} className="border-l-2 border-line pl-4">
              <p className="font-semibold">{ACTION_LABEL[e.action] ?? e.action} by {e.actor?.name ?? 'a removed admin'}</p>
              <p className="text-sm text-muted"><time dateTime={e.createdAt}>{formatDateTime(e.createdAt)}</time></p>
              {e.action === 'EVENT_UPDATED' && e.changes && (
                <ul className="mt-1 text-sm">
                  {Object.entries(e.changes).map(([field, c]) => {
                    const { from, to } = (c ?? {}) as { from?: unknown; to?: unknown };
                    return <li key={field}><span className="capitalize">{FIELD_LABEL[field] ?? field}</span>: {showValue(field, from)} → {showValue(field, to)}</li>;
                  })}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
