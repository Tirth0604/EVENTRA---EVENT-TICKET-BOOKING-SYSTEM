import { Link } from 'react-router';
import { PolicyPage } from '@/components/layout/PolicyPage';

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy" updated="13 December 2026">
      <p>This page lists what Eventra stores about you and why. It reflects how the service works today.</p>

      <h2>What we store</h2>
      <ul>
        <li>Your name, email address and whether you have confirmed that address.</li>
        <li>A hash of your password, never the password itself. If you connect Google, the ID Google gives us for your account (not your Google password).</li>
        <li>Your bookings: event, number of tickets, price at booking, and when you booked or cancelled.</li>
        <li>Your sign-in sessions, so they can expire or be signed out (for example after a password change).</li>
        <li>Emails we are about to send you. Their content is deleted once they are sent or have failed for good.</li>
      </ul>

      <h2>Sign-in alerts</h2>
      <p>When you log in, we email you the time, the browser description your device sends and its IP address, so you can spot sign-ins that weren’t you.</p>

      <h2>In your browser</h2>
      <p>We use a sign-in cookie that scripts can’t read. Your theme choice is kept in local storage, and whether you’ve seen the intro animation is kept for the current tab only. We don’t use advertising or analytics trackers.</p>

      <h2>Payments</h2>
      <p>No payment is taken and we store no card or bank details.</p>

      <h2>Your choices</h2>
      <p>You can change your password, connect Google and see your bookings from your account. For anything else, including deleting your account, contact <Link to="/support">Support</Link>.</p>
    </PolicyPage>
  );
}
