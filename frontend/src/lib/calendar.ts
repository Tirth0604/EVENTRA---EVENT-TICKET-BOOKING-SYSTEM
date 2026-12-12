import type { Booking } from '@/types/api';
import { place } from './format';

/** Events have no end time yet, so calendar entries assume this length and say so. */
export const ASSUMED_HOURS = 3;

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

/** Builds an .ics file. */
export function bookingToIcs(b: Booking) {
  const start = new Date(b.event.startsAt);
  const end = new Date(start.getTime() + ASSUMED_HOURS * 3600_000);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eventra//Booking//EN', 'BEGIN:VEVENT',
    `UID:${b.id}@eventra`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(b.event.name)}`, `LOCATION:${esc(place(b.event))}`,
    `DESCRIPTION:${esc(`Booking ${b.bookingReference}, ${b.tickets} ticket(s). Start time is from the organiser; the ${ASSUMED_HOURS}-hour end time assumed by Eventra.`)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcs(b: Booking) {
  const url = URL.createObjectURL(new Blob([bookingToIcs(b)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${b.bookingReference}.ics` });
  a.click();
  URL.revokeObjectURL(url);
}
