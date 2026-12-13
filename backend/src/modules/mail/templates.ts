import type { MailMessage } from './mailer.js';

type Recipient = { name: string; email: string };

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Beige card with the Eventra wordmark; inline styles because mail clients drop <style>. */
function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1a1714">${p}</p>`)
    .join('');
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

export function welcomeEmail(to: Recipient, appUrl: string, verifyLink?: string): MailMessage {
  const verify = verifyLink
    ? `\nPlease confirm this is your email address (link valid for 24 hours):\n${verifyLink}\n`
    : '';
  return {
    to: to.email,
    subject: 'Welcome to Eventra',
    text: `Hi ${to.name},\n\nYour Eventra account is ready. Browse events and book seats: ${appUrl}/events\n${verify}`,
    html: layout(
      `Welcome, ${to.name}`,
      [
        'Your Eventra account is ready. Concerts, matches, plays and talks, all in one place.',
        ...(verifyLink
          ? ['Please confirm this is your email address. The link is valid for 24 hours.']
          : []),
      ],
      verifyLink
        ? { label: 'Confirm email address', url: verifyLink }
        : { label: 'Explore events', url: `${appUrl}/events` },
    ),
  };
}

export function verificationEmail(to: Recipient, verifyLink: string): MailMessage {
  return {
    to: to.email,
    subject: 'Confirm your Eventra email address',
    text: `Hi ${to.name},\n\nConfirm this is your email address (link valid for 24 hours):\n${verifyLink}\n\nIf you didn't create an Eventra account, ignore this email.\n`,
    html: layout(
      'Confirm your email',
      [
        `Hi ${esc(to.name)}, confirm this is your email address. The link is valid for 24 hours.`,
        "If you didn't create an Eventra account, ignore this email.",
      ],
      { label: 'Confirm email address', url: verifyLink },
    ),
  };
}

/** Sent when Google sign-in is connected to an existing account. */
export function googleLinkedEmail(
  to: Recipient,
  appUrl: string,
  passwordRemoved: boolean,
): MailMessage {
  const removed = passwordRemoved
    ? 'The password that was set on this account before the address was confirmed has been removed and its sessions signed out. Sign in with Google, or set a new password from the reset page.'
    : '';
  return {
    to: to.email,
    subject: 'Google sign-in connected to your Eventra account',
    text: `Hi ${to.name},\n\nGoogle sign-in is now connected to your account.\n${removed ? removed + '\n' : ''}\nIf this wasn't you, reset your password: ${appUrl}/forgot-password\n`,
    html: layout(
      'Google sign-in connected',
      [
        `Hi ${esc(to.name)}, Google sign-in is now connected to your account.`,
        ...(removed ? [esc(removed)] : []),
        "If this wasn't you, reset your password straight away.",
      ],
      { label: 'Reset password', url: `${appUrl}/forgot-password` },
    ),
  };
}

export function loginAlertEmail(
  to: Recipient,
  meta: { when: Date; userAgent?: string; ip?: string; method: string },
  appUrl: string,
): MailMessage {
  const when =
    meta.when.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }) + ' IST';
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
      [
        `Hi ${esc(to.name)}, your password was just changed and your other sessions were signed out.`,
        "If this wasn't you, reset it now.",
      ],
      { label: 'Reset password', url: `${appUrl}/forgot-password` },
    ),
  };
}

// ---------- bookings ----------

type BookingMailFacts = {
  id: string;
  bookingReference: string;
  tickets: number;
  totalPrice: number;
  event: { name: string; venue: string; city: string; startsAt: Date };
};

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const istDateTime = (d: Date) =>
  d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }) +
  ' IST';
const NO_PAYMENT = 'No payment has been taken: Eventra does not process payments yet.';
const CANCEL_TERMS =
  'You can cancel from My bookings any time before the event starts; your seats are released straight away.';

export function bookingConfirmedEmail(
  to: Recipient,
  b: BookingMailFacts,
  appUrl: string,
): MailMessage {
  const where = `${b.event.venue}, ${b.event.city}`;
  const qty = `${b.tickets} ticket${b.tickets === 1 ? '' : 's'}`;
  const link = `${appUrl}/bookings/${b.id}`;
  return {
    to: to.email,
    subject: `Booking confirmed: ${b.event.name} (${b.bookingReference})`,
    text:
      `Hi ${to.name},\n\nYour booking is confirmed.\n\n` +
      `Event: ${b.event.name}\nWhen: ${istDateTime(b.event.startsAt)}\nWhere: ${where}\n` +
      `Tickets: ${qty}\nTotal: ${rupees(b.totalPrice)}\nReference: ${b.bookingReference}\n\n` +
      `${CANCEL_TERMS}\n${NO_PAYMENT}\n\nView your booking: ${link}\n`,
    html: layout(
      'Booking confirmed',
      [
        `Hi ${esc(to.name)}, your booking for <strong>${esc(b.event.name)}</strong> is confirmed.`,
        `<strong>When:</strong> ${esc(istDateTime(b.event.startsAt))}<br><strong>Where:</strong> ${esc(where)}<br>` +
          `<strong>Tickets:</strong> ${qty}<br><strong>Total:</strong> ${rupees(b.totalPrice)}<br><strong>Reference:</strong> ${esc(b.bookingReference)}`,
        esc(CANCEL_TERMS),
        esc(NO_PAYMENT),
      ],
      { label: 'View booking', url: link },
    ),
  };
}

export function bookingCancelledEmail(
  to: Recipient,
  b: BookingMailFacts,
  appUrl: string,
): MailMessage {
  return {
    to: to.email,
    subject: `Booking cancelled: ${b.event.name} (${b.bookingReference})`,
    text:
      `Hi ${to.name},\n\nYour booking ${b.bookingReference} for ${b.event.name} (${istDateTime(b.event.startsAt)}) has been cancelled ` +
      `and its ${b.tickets} seat${b.tickets === 1 ? '' : 's'} released.\n${NO_PAYMENT}\n\nFind another event: ${appUrl}/events\n`,
    html: layout(
      'Booking cancelled',
      [
        `Hi ${esc(to.name)}, your booking <strong>${esc(b.bookingReference)}</strong> for ${esc(b.event.name)} has been cancelled and its seats released.`,
        esc(NO_PAYMENT),
      ],
      { label: 'Find another event', url: `${appUrl}/events` },
    ),
  };
}

/** One email per person, however many of their bookings the change affects. */
export function eventChangedEmail(to: Recipient, bookings: BookingMailFacts[], appUrl: string): MailMessage {
  const b = bookings[0]!;
  const where = `${b.event.venue}, ${b.event.city}`;
  const refs = bookings.map((x) => x.bookingReference).join(', ');
  const stands = bookings.length === 1 ? `Your booking ${refs} still stands.` : `Your bookings ${refs} still stand.`;
  const link = bookings.length === 1 ? `${appUrl}/bookings/${b.id}` : `${appUrl}/bookings`;
  const cancelLine = `If the new details don't work for you, ${CANCEL_TERMS.charAt(0).toLowerCase()}${CANCEL_TERMS.slice(1)}`;
  return {
    to: to.email,
    subject: `Event details changed: ${b.event.name}`,
    text:
      `Hi ${to.name},\n\nThe organiser changed the date, time or venue of ${b.event.name}. ${stands}\n\n` +
      `New time: ${istDateTime(b.event.startsAt)}\nVenue: ${where}\n\n` +
      `${cancelLine}\n\nView your ${bookings.length === 1 ? 'booking' : 'bookings'}: ${link}\n`,
    html: layout(
      'Event details changed',
      [
        `Hi ${esc(to.name)}, the organiser changed the date, time or venue of <strong>${esc(b.event.name)}</strong>. ${esc(stands)}`,
        `<strong>New time:</strong> ${esc(istDateTime(b.event.startsAt))}<br><strong>Venue:</strong> ${esc(where)}`,
        esc(cancelLine),
      ],
      { label: bookings.length === 1 ? 'View booking' : 'View bookings', url: link },
    ),
  };
}
