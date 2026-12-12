import { Link } from 'react-router';
import { PolicyPage } from '@/components/layout/PolicyPage';

export default function TermsPage() {
  return (
    <PolicyPage title="Booking terms" updated="13 December 2026">
      <p>These terms describe how bookings on Eventra work today. They will change if Eventra starts taking payments.</p>

      <h2>Who lists the events</h2>
      <p>Events are published and managed by Eventra’s administrators on behalf of the organisers. Each event page shows its venue, city, start time (India Standard Time), price per ticket and the seats left.</p>

      <h2>What a booking is</h2>
      <p>A booking reserves seats for you and gives you a booking reference to show at the venue. No payment is taken: Eventra does not process payments yet, so there is nothing to charge or refund. The price shown on a booking is the ticket price at the moment you confirmed.</p>
      <p>Seats are checked again when you confirm. If they have gone, or the price changed while you were reviewing, nothing is booked and you are asked again.</p>

      <h2>Cancelling</h2>
      <p>You can cancel a confirmed booking from <Link to="/bookings">My bookings</Link> at any time before the event starts. The seats go back on sale straight away. Once an event has started, its bookings can no longer be cancelled.</p>

      <h2>If an event changes</h2>
      <p>If the date, start time, venue or city of an event you have booked changes, we email the address on your account and your booking stays valid for the new details. If the new details don’t suit you, you can cancel before the event starts. An event that still has confirmed bookings cannot be deleted.</p>

      <h2>Questions</h2>
      <p>See <Link to="/support">Support</Link>.</p>
    </PolicyPage>
  );
}
