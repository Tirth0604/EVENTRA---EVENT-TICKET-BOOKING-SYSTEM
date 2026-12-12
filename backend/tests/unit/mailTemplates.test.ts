import { describe, expect, it } from 'vitest';
import { welcomeEmail } from '../../src/modules/mail/templates.js';

describe('mail templates', () => {
  it('escapes user-supplied names in HTML', () => {
    const msg = welcomeEmail(
      { name: '<img src=x onerror=alert(1)>', email: 'a@b.co' },
      'http://localhost:5173',
    );
    expect(msg.html).not.toContain('<img src=x');
    expect(msg.html).toContain('&lt;img');
  });
});
