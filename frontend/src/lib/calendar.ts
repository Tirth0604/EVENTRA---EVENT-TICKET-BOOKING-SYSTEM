import type { Booking } from '@/types/api';

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');

/** Builds an .ics file (assumes a 3-hour slot; the event has no end time). */
export function bookingToIcs(b: Booking) {
  const start = new Date(b.event.startsAt);
  const end = new Date(start.getTime() + 3 * 3600_000);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eventra//Booking//EN', 'BEGIN:VEVENT',
    `UID:${b.id}@eventra`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(b.event.name)}`, `LOCATION:${esc(b.event.venue)}`,
    `DESCRIPTION:${esc(`Booking ${b.bookingReference} — ${b.tickets} ticket(s)`)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcs(b: Booking) {
  const url = URL.createObjectURL(new Blob([bookingToIcs(b)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${b.bookingReference}.ics` });
  a.click();
  URL.revokeObjectURL(url);
}
