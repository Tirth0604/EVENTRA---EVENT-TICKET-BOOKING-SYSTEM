export type Role = 'USER' | 'ADMIN';
export type Category =
  | 'CONCERT' | 'CONFERENCE' | 'SPORTS' | 'THEATRE' | 'MUSIC'
  | 'TECHNOLOGY' | 'WORKSHOP' | 'FESTIVAL' | 'COMEDY' | 'ART_CULTURE';
export type EventStatus = 'AVAILABLE' | 'LIMITED' | 'SOLD_OUT' | 'ENDED';
export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  emailVerified: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  description: string | null;
  venue: string;
  city: string;
  category: Category;
  startsAt: string;
  /** paise */
  ticketPrice: number;
  totalSeats: number;
  seatsAvailable: number;
  imageUrl: string | null;
  status: EventStatus;
  isBookable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminEventItem extends EventItem {
  confirmedTickets: number;
  confirmedBookings: number;
}

export interface Booking {
  id: string;
  bookingReference: string;
  tickets: number;
  unitTicketPrice: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  canCancel: boolean;
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    city: string;
    category: Category;
    startsAt: string;
    imageUrl: string | null;
    seatsAvailable: number;
    isDeleted: boolean;
    hasStarted: boolean;
  };
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  items: T[];
  pagination: Pagination;
}

export interface AdminStats {
  totalEvents: number;
  upcomingEvents: number;
  pastEvents: number;
  soldOutEvents: number;
  availableSeats: number;
  upcomingCapacity: number;
  utilization: number;
  confirmedBookings: number;
  confirmedTickets: number;
  cancelledBookings: number;
  confirmedBookingValue: number;
  ticketsByCategory: { category: Category; tickets: number }[];
  bookingsByDay: { day: string; tickets: number; bookings: number }[];
}

export interface AuditEntry {
  id: string;
  action: 'EVENT_CREATED' | 'EVENT_UPDATED' | 'EVENT_DELETED' | 'SEATS_ADDED' | string;
  changes: Record<string, { from: unknown; to: unknown } | unknown> | null;
  createdAt: string;
  actor: { name: string } | null;
}
