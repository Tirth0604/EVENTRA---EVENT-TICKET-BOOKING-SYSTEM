import { describe, expect, it } from 'vitest';
import { bookingToIcs } from '@/lib/calendar';
import { aBooking } from '../utils/render';

describe('calendar export', () => {
  it('uses venue and city, and states the assumed 3-hour duration in the entry', () => {
    const ics = bookingToIcs(aBooking());
    expect(ics).toContain('LOCATION:NSCI Dome\\, Mumbai');
    expect(ics).toContain('DTSTART:20270115T143000Z');
    expect(ics).toContain('DTEND:20270115T173000Z');
    expect(ics).toMatch(/DESCRIPTION:.*end time assumed/i);
  });
});
