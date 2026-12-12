import type { MailMessage } from './mailer.js';

type Recipient = { name: string; email: string };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Beige card with the Eventra wordmark; inline styles because mail clients drop <style>. */
function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1a1714">${p}</p>`).join('');
  const button = cta
    ? `<p style="margin:22px 0"><a href="${esc(cta.url)}" style="display:inline-block;background:#2e5e4e;color:#f6f1e8;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${esc(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#ece4d6;padding:32px 16px;font-family:Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#f6f1e8;border-radius:18px;border:1px solid #cfc3af">
<tr><td style="padding:28px 28px 8px"><span style="font-size:22px;font-weight:900;letter-spacing:.04em;color:#1a1714">EVENTRA</span></td></tr>
<tr><td style="padding:8px 28px 24px"><h1 style="margin:0 0 16px;font-size:22px;color:#1a1714">${esc(title)}</h1>${body}${button}
<p style="margin:24px 0 0;font-size:12px;color:#5f574d">You're receiving this because of activity on your Eventra account.</p></td></tr>
</table></body></html>`;
}

export function welcomeEmail(to: Recipient, appUrl: string): MailMessage {
  return {
    to: to.email,
    subject: 'Welcome to Eventra',
    text: `Hi ${to.name},\n\nYour Eventra account is ready. Browse events and book seats: ${appUrl}/events\n`,
    html: layout(`Welcome, ${to.name}`, ['Your Eventra account is ready. Concerts, matches, plays and talks, with live seat availability.'], {
      label: 'Explore events',
      url: `${appUrl}/events`,
    }),
  };
}

export function loginAlertEmail(to: Recipient, meta: { when: Date; userAgent?: string; ip?: string; method: string }, appUrl: string): MailMessage {
  const when = meta.when.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ' IST';
  const device = meta.userAgent || 'Unknown device';
  return {
    to: to.email,
    subject: 'New sign-in to your Eventra account',
    text: `Hi ${to.name},\n\nYour account was signed in to (${meta.method}).\nWhen: ${when}\nDevice: ${device}\nIP: ${meta.ip ?? 'unknown'}\n\nIf this wasn't you, reset your password now: ${appUrl}/forgot-password\n`,
    html: layout(
      'New sign-in',
      [
        `Hi ${esc(to.name)}, your account was just signed in to (${esc(meta.method)}).`,
        `<strong>When:</strong> ${esc(when)}<br><strong>Device:</strong> ${esc(device)}<br><strong>IP:</strong> ${esc(meta.ip ?? 'unknown')}`,
        "If this wasn't you, reset your password straight away.",
      ],
      { label: 'Reset password', url: `${appUrl}/forgot-password` },
    ),
  };
}

export function passwordResetEmail(to: Recipient, link: string, minutes: number): MailMessage {
  return {
    to: to.email,
    subject: 'Reset your Eventra password',
    text: `Hi ${to.name},\n\nUse this link to choose a new password. It works once and expires in ${minutes} minutes:\n${link}\n\nIf you didn't ask for this, ignore this email; your password stays the same.\n`,
    html: layout(
      'Reset your password',
      [
        `Hi ${esc(to.name)}, we received a request to reset your password.`,
        `The link works once and expires in ${minutes} minutes. If you didn't ask for this, ignore this email; your password stays the same.`,
      ],
      { label: 'Choose a new password', url: link },
    ),
  };
}

export function passwordChangedEmail(to: Recipient, appUrl: string): MailMessage {
  return {
    to: to.email,
    subject: 'Your Eventra password was changed',
    text: `Hi ${to.name},\n\nYour password was just changed and other sessions were signed out.\nIf this wasn't you, reset it now: ${appUrl}/forgot-password\n`,
    html: layout(
      'Password changed',
      [`Hi ${esc(to.name)}, your password was just changed and your other sessions were signed out.`, "If this wasn't you, reset it now."],
      { label: 'Reset password', url: `${appUrl}/forgot-password` },
    ),
  };
}
