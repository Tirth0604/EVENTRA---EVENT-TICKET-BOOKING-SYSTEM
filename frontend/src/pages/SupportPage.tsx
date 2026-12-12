import { Link } from 'react-router';
import { PolicyPage } from '@/components/layout/PolicyPage';

export default function SupportPage() {
  // Set per deployment; never hard-code a contact address that nobody reads.
  const email = (import.meta.env.VITE_SUPPORT_EMAIL as string | undefined)?.trim();
  return (
    <PolicyPage title="Support">
      <h2>Contact</h2>
      {email ? (
        <p>Email <a href={`mailto:${email}`}>{email}</a>. Include your booking reference if your question is about a booking.</p>
      ) : (
        <p>A support contact has not been configured for this deployment yet. Please contact the team that runs this Eventra site.</p>
      )}

      <h2>Common questions</h2>
      <h3>How do I cancel?</h3>
      <p>Open <Link to="/bookings">My bookings</Link>, choose the booking and select Cancel booking. You can cancel any time before the event starts.</p>
      <h3>Did my booking go through?</h3>
      <p>Every confirmed booking appears in My bookings with its reference. If your connection dropped while booking, it’s safe to try again: the same attempt can never book twice.</p>
      <h3>I didn’t get an email</h3>
      <p>Emails can take a few minutes and sometimes land in spam. Your bookings are always in My bookings, whether or not an email arrived.</p>
      <h3>Do I pay on Eventra?</h3>
      <p>No. Eventra doesn’t take payments yet; a booking reserves seats only. See the <Link to="/terms">booking terms</Link>.</p>
    </PolicyPage>
  );
}
