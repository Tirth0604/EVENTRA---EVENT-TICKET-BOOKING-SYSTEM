import { toast } from 'sonner';
import { ApiError } from '@/api/client';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useCancelBooking } from './useBookTickets';
import { plural } from '@/lib/format';
import type { Booking } from '@/types/api';

export function CancelBookingDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  const cancel = useCancelBooking();
  return (
    <ConfirmDialog
      open={!!booking}
      onOpenChange={(o) => !o && !cancel.isPending && onClose()}
      title="Cancel this booking?"
      description={
        booking && (
          <>
            You’re cancelling <strong className="text-paper">{plural(booking.tickets, 'ticket')}</strong> for{' '}
            <strong className="text-paper">{booking.event.name}</strong>. The seats go back on sale straight away and this can’t be undone.
          </>
        )
      }
      cancelLabel="Keep booking"
      confirmLabel="Cancel booking"
      destructive
      loading={cancel.isPending}
      onConfirm={async () => {
        if (!booking) return;
        try {
          await cancel.mutateAsync(booking.id);
          toast.success('Booking cancelled', { description: `${plural(booking.tickets, 'ticket')} returned to ${booking.event.name}.` });
          onClose();
        } catch (e) {
          toast.error('Couldn’t cancel', { description: e instanceof ApiError ? e.message : 'Please try again.' });
          onClose();
        }
      }}
    />
  );
}
