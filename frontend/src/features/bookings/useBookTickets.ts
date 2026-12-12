import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, eventsApi } from '@/api/endpoints';

function invalidateInventory(qc: ReturnType<typeof useQueryClient>, eventId?: string) {
  void qc.invalidateQueries({ queryKey: ['events'] });
  if (eventId) void qc.invalidateQueries({ queryKey: ['event', eventId] });
  void qc.invalidateQueries({ queryKey: ['bookings'] });
  void qc.invalidateQueries({ queryKey: ['admin'] });
}

/** Not retried automatically: a booking is not idempotent. */
export function useBookTickets(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (tickets: number) => eventsApi.book(eventId, tickets),
    onSuccess: ({ booking }) => {
      qc.setQueryData(['booking', booking.id], { booking });
      invalidateInventory(qc, eventId);
    },
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) => bookingsApi.cancel(bookingId),
    onSuccess: ({ booking }) => {
      qc.setQueryData(['booking', booking.id], { booking });
      invalidateInventory(qc, booking.event.id);
    },
  });
}
