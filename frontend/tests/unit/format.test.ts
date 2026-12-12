import { describe, expect, it } from 'vitest';
import { formatINR, istLocalToIso, isoToIstLocal, plural, rupeesToPaise, dateParts } from '@/lib/format';
import { bookingToIcs } from '@/lib/calendar';
import type { Booking } from '@/types/api';

describe('money formatting (API money is integer paise)', () => {
  it('formats paise as Indian rupees with lakh grouping', () => {
    expect(formatINR(52654700)).toBe('₹5,26,547');
    expect(formatINR(299900)).toBe('₹2,999');
    expect(formatINR(12345)).toBe('₹123.45');
  });
  it('shows zero as Free', () => {
    expect(formatINR(0)).toBe('Free');
  });
  it('converts rupees to paise without float drift', () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
  });
});

describe('IST date handling', () => {
  it('round-trips an IST wall-clock time through ISO', () => {
    const iso = istLocalToIso('2027-02-14T19:30');
    expect(new Date(iso).toISOString()).toBe('2027-02-14T14:00:00.000Z');
    expect(isoToIstLocal('2027-02-14T14:00:00.000Z')).toBe('2027-02-14T19:30');
  });
  it('renders poster date parts in IST even near midnight UTC', () => {
    // 20:00 UTC on the 14th is 01:30 IST on the 15th
    expect(dateParts('2027-02-14T20:00:00.000Z').day).toBe('15');
  });
  it('pluralises with Indian digit grouping', () => {
    expect(plural(1, 'seat')).toBe('1 seat');
    expect(plural(100000, 'seat')).toBe('1,00,000 seats');
  });
});

describe('calendar export', () => {
  const booking = {
    id: 'b1', bookingReference: 'EVN-TEST0001', tickets: 2,
    event: { name: 'Jazz, Blues; and \\ more', venue: 'Blue Note, Pune', startsAt: '2027-01-01T14:30:00.000Z' },
  } as unknown as Booking;

  it('escapes RFC 5545 text characters', () => {
    const ics = bookingToIcs(booking);
    expect(ics).toContain('SUMMARY:Jazz\\, Blues\\; and \\\\ more');
    expect(ics).toContain('LOCATION:Blue Note\\, Pune');
  });
  it('uses CRLF line endings and UTC timestamps', () => {
    const ics = bookingToIcs(booking);
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20270101T143000Z');
    expect(ics).toContain('DTEND:20270101T173000Z');
  });
});
