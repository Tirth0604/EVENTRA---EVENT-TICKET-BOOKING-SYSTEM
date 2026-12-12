import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '@/schemas/auth';
import { eventFormSchema } from '@/schemas/event';

const issues = (r: { success: boolean; error?: { issues: readonly { path: readonly PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.map(String).join('.'), i.message]));

describe('auth form schemas', () => {
  it('requires a valid email and a password to log in', () => {
    expect(issues(loginSchema.safeParse({ email: 'nope', password: '' }))).toEqual({
      email: 'Enter a valid email address.',
      password: 'Enter your password.',
    });
  });

  it('enforces the password policy and matching confirmation on register', () => {
    const r = registerSchema.safeParse({ name: 'A', email: 'a@b.co', password: 'abcdefgh', confirmPassword: 'x' });
    expect(issues(r).password).toMatch(/letter and a number/);
    expect(issues(r).confirmPassword).toBe('Passwords don’t match.');
  });

  it('accepts a valid registration', () => {
    expect(registerSchema.safeParse({ name: 'Diya', email: 'diya@b.co', password: 'Secret123', confirmPassword: 'Secret123' }).success).toBe(true);
  });
});

describe('event form schema', () => {
  const valid = {
    eventCode: 'qa-rooftop', name: 'Rooftop Sessions', venue: 'Terrace', city: 'Pune', category: 'MUSIC',
    date: '2099-02-14', time: '19:30', ticketPrice: '799', totalSeats: '120', description: '', imageUrl: '',
  };

  it('normalises the event code to upper case and coerces numbers', () => {
    const r = eventFormSchema('create').parse(valid);
    expect(r.eventCode).toBe('QA-ROOFTOP');
    expect(r.ticketPrice).toBe(799);
    expect(r.totalSeats).toBe(120);
  });

  it('rejects a start time in the past when creating', () => {
    const r = eventFormSchema('create').safeParse({ ...valid, date: '2001-01-01' });
    expect(issues(r).date).toBe('The event must start in the future.');
  });

  it('rejects negative prices, fractional paise and out-of-range seats', () => {
    expect(issues(eventFormSchema('create').safeParse({ ...valid, ticketPrice: '-1' })).ticketPrice).toMatch(/negative/);
    expect(issues(eventFormSchema('create').safeParse({ ...valid, ticketPrice: '1.999' })).ticketPrice).toMatch(/two decimal/);
    expect(issues(eventFormSchema('create').safeParse({ ...valid, totalSeats: '0' })).totalSeats).toMatch(/At least 1/);
    expect(issues(eventFormSchema('create').safeParse({ ...valid, totalSeats: '1000001' })).totalSeats).toMatch(/1,000,000/);
  });

  it('ignores total seats when editing (seats only change via add-seats)', () => {
    expect(eventFormSchema('edit').safeParse({ ...valid, totalSeats: 'anything' }).success).toBe(true);
  });

  it('only accepts http(s) image URLs', () => {
    expect(issues(eventFormSchema('create').safeParse({ ...valid, imageUrl: 'javascript:alert(1)' })).imageUrl).toBeDefined();
    expect(eventFormSchema('create').safeParse({ ...valid, imageUrl: 'https://images.example.com/a.jpg' }).success).toBe(true);
  });
});

describe('event form schema: city', () => {
  it('requires a city', () => {
    const r = eventFormSchema('edit').safeParse({ eventCode: 'ABC', name: 'Show', venue: 'Hall', city: ' ', category: 'MUSIC', date: '2099-01-01', time: '10:00', ticketPrice: '1' });
    expect(issues(r).city).toBe('Enter a city.');
  });
});
