import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingsApi, eventsApi } from '@/api/endpoints';

function invalidateInventory(qc: ReturnType<typeof useQueryClient>, eventId?: string) {
  void qc.invalidateQueries({ queryKey: ['events'] });
  if (eventId) void qc.invalidateQueries({ queryKey: ['event', eventId] });
  void qc.invalidateQueries({ queryKey: ['bookings'] });
  void qc.invalidateQueries({ queryKey: ['admin'] });
}

/** A fresh key per reviewed booking: a retry of the same attempt reuses it, so it can never book twice. */
export const newIdempotencyKey = () => crypto.randomUUID();

/** Never retried automatically; the user retries with the same key after an unclear failure. */
export function useBookTickets(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { tickets: number; idempotencyKey: string; expectedUnitPrice: number }) =>
      eventsApi.book(eventId, v.tickets, { idempotencyKey: v.idempotencyKey, expectedUnitPrice: v.expectedUnitPrice }),
    onSuccess: ({ booking }) => {
      qc.setQueryData(['booking', booking.id], { booking });
      invalidateInventory(qc, eventId);
    },
    // A conflict means our view of the event is stale: refetch it.
    onError: () => void qc.invalidateQueries({ queryKey: ['event', eventId] }),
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
