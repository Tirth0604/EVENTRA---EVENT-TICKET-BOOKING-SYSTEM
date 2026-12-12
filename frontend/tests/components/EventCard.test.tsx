import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { EventCard } from '@/components/events/EventCard';
import { anEvent } from '../utils/render';

const renderCard = (over = {}) =>
  render(
    <MemoryRouter>
      <EventCard event={anEvent(over)} />
    </MemoryRouter>,
  );

describe('EventCard', () => {
  it('gives screen readers the full date, including the year', () => {
    renderCard();
    const time = document.querySelector('time')!;
    expect(time).toHaveAttribute('datetime', '2027-01-15T14:30:00.000Z');
    expect(time).toHaveTextContent(/15 Jan 2027/);
  });

  it('shows name, price, venue and seats left, with a booking link', () => {
    renderCard();
    expect(screen.getByRole('heading', { name: 'Neon Nights' })).toBeInTheDocument();
    expect(screen.getByText('₹1,499')).toBeInTheDocument();
    expect(screen.getByText('NSCI Dome, Mumbai')).toBeInTheDocument();
    expect(screen.getByText('40 seats left')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book tickets for Neon Nights' })).toHaveAttribute('href', '/events/e1?book=1');
  });

  it('disables booking for a sold-out event and says why', () => {
    renderCard({ status: 'SOLD_OUT', seatsAvailable: 0, isBookable: false });
    const btn = screen.getByRole('button', { name: 'Book tickets' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAccessibleDescription('Sold out — no seats left');
    expect(screen.getByText('No seats left')).toBeInTheDocument();
  });

  it('disables booking once the event has started', () => {
    renderCard({ status: 'ENDED', isBookable: false });
    expect(screen.getByRole('button', { name: 'Book tickets' })).toHaveAccessibleDescription('This event has already started');
    expect(screen.getByText('Booking closed')).toBeInTheDocument();
  });

  it('labels free events as Free', () => {
    renderCard({ ticketPrice: 0 });
    expect(screen.getByText('Free')).toBeInTheDocument();
  });
});
