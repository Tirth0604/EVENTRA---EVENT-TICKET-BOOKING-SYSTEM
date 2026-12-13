import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Demo accounts receive sign-in alerts and booking emails once a real provider is configured,
// so they must use a domain reserved for examples (RFC 2606), never one that someone can own.
describe('demo seed data', () => {
  const source = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');
  const emails = [...source.matchAll(/['"`]([\w.+-]+@[\w.-]+\.[a-z]{2,})['"`]/gi)].map((m) => m[1]!);

  it('has demo accounts', () => {
    expect(emails.length).toBeGreaterThanOrEqual(4);
  });

  it('uses only example.com addresses', () => {
    expect(emails.filter((e) => !e.toLowerCase().endsWith('@example.com'))).toEqual([]);
  });
});
