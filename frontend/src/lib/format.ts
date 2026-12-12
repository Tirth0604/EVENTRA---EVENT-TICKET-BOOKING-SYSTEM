import type { Category } from '@/types/api';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const TZ = 'Asia/Kolkata';

/** API money is integer paise. */
export function formatINR(paise: number) {
  if (paise === 0) return 'Free';
  return inr.format(paise / 100);
}
export const rupeesToPaise = (r: number) => Math.round(r * 100);
export const paiseToRupees = (p: number) => p / 100;

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', ...opts }).format(new Date(iso));
}
export function formatTime(iso: string) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso));
}
/** Venue and city as one line, e.g. "NSCI Dome, Mumbai". */
export const place = (e: { venue: string; city: string }) => `${e.venue}, ${e.city}`;
export function formatDateTime(iso: string) {
  return `${formatDate(iso, { weekday: 'short' })}, ${formatTime(iso)} IST`;
}
/** Poster-style date parts in IST. */
export function dateParts(iso: string) {
  const d = new Date(iso);
  const p = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o }).format(d);
  return { day: p({ day: '2-digit' }), month: p({ month: 'short' }), weekday: p({ weekday: 'short' }), time: formatTime(iso) };
}

export const CATEGORY_LABEL: Record<Category, string> = {
  CONCERT: 'Concert', CONFERENCE: 'Conference', SPORTS: 'Sports', THEATRE: 'Theatre', MUSIC: 'Music',
  TECHNOLOGY: 'Technology', WORKSHOP: 'Workshop', FESTIVAL: 'Festival', COMEDY: 'Comedy', ART_CULTURE: 'Art & culture',
};
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];

export function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n.toLocaleString('en-IN')} ${n === 1 ? word : pluralWord}`;
}

/** Convert an <input type="datetime-local"> value (IST wall time) to ISO with offset. */
export function istLocalToIso(local: string) {
  return `${local}:00+05:30`;
}
export function isoToIstLocal(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600_000);
  return d.toISOString().slice(0, 16);
}
