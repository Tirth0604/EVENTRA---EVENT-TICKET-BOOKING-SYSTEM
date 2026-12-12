import type { Booking, Event } from '@prisma/client';

export function canCancel(b: Pick<Booking, 'status'>, e: Pick<Event, 'startsAt'>, now: Date) {
  return b.status === 'CONFIRMED' && e.startsAt.getTime() > now.getTime();
}

export function presentBooking(b: Booking & { event: Event }, now: Date) {
  return {
    id: b.id,
    bookingReference: b.bookingReference,
    tickets: b.tickets,
    unitTicketPrice: b.unitTicketPrice,
    totalPrice: b.totalPrice,
    status: b.status,
    bookedAt: b.bookedAt.toISOString(),
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
    canCancel: canCancel(b, b.event, now),
    event: {
      id: b.event.id,
      eventCode: b.event.eventCode,
      name: b.event.name,
      venue: b.event.venue,
      category: b.event.category,
      startsAt: b.event.startsAt.toISOString(),
      imageUrl: b.event.imageUrl,
      seatsAvailable: b.event.seatsAvailable,
      isDeleted: b.event.deletedAt !== null,
      hasStarted: b.event.startsAt.getTime() <= now.getTime(),
    },
  };
}

export type BookingDto = ReturnType<typeof presentBooking>;
