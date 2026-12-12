import { api, qs } from './client';
import type { AdminEventItem, AdminStats, AuditEntry, Booking, Category, EventItem, Page, User } from '@/types/api';

export interface EventFilters {
  q?: string;
  category?: Category | '';
  city?: string;
  /** true hides sold-out events */
  available?: boolean;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: 'startsAt' | 'ticketPrice' | 'name' | 'seatsAvailable';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface EventPayload {
  eventCode: string;
  name: string;
  venue: string;
  city: string;
  category: Category;
  startsAt: string;
  ticketPrice: number;
  totalSeats?: number;
  description?: string | null;
  imageUrl?: string | null;
}

export const authApi = {
  me: (signal?: AbortSignal) => api<{ user: User }>('/auth/me', { signal }),
  login: (body: { email: string; password: string }) =>
    api<{ user: User; token: string; expiresAt: string }>('/auth/login', { method: 'POST', body }),
  register: (body: { name: string; email: string; password: string }) =>
    api<{ user: User }>('/auth/register', { method: 'POST', body }),
  logout: () => api<null>('/auth/logout', { method: 'POST' }),
  verifyEmail: (token: string) => api<null>('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: () => api<null>('/auth/resend-verification', { method: 'POST' }),
  linkGoogle: (credential: string) => api<{ user: User }>('/auth/google/link', { method: 'POST', body: { credential } }),
  google: (credential: string) =>
    api<{ user: User; token: string; expiresAt: string }>('/auth/google', { method: 'POST', body: { credential } }),
  forgotPassword: (email: string) => api<null>('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (token: string, password: string) =>
    api<null>('/auth/reset-password', { method: 'POST', body: { token, password } }),
  changePassword: (body: { currentPassword?: string; newPassword: string }) =>
    api<{ user: User; token: string; expiresAt: string }>('/auth/change-password', { method: 'POST', body }),
};

export const eventsApi = {
  cities: (signal?: AbortSignal) => api<{ cities: { city: string; count: number }[] }>('/events/cities', { signal }),
  search: (f: EventFilters, signal?: AbortSignal) =>
    api<Page<EventItem>>(`/events/search${qs({ ...f })}`, { signal }),
  get: (id: string, signal?: AbortSignal) => api<{ event: EventItem }>(`/events/${id}`, { signal }),
  create: (body: EventPayload) => api<{ event: EventItem }>('/events', { method: 'POST', body }),
  update: (id: string, body: Partial<EventPayload>) => api<{ event: EventItem }>(`/events/${id}`, { method: 'PUT', body }),
  remove: (id: string) => api<null>(`/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: string, seats: number) =>
    api<{ event: EventItem }>(`/events/${id}/add-seats`, { method: 'POST', body: { seats } }),
  /** The key makes retries safe; the expected price makes the server refuse if it changed since review. */
  book: (id: string, tickets: number, o: { idempotencyKey: string; expectedUnitPrice: number }) =>
    api<{ booking: Booking }>(`/events/${id}/book`, {
      method: 'POST',
      body: { tickets, expectedUnitPrice: o.expectedUnitPrice },
      headers: { 'Idempotency-Key': o.idempotencyKey },
    }),
};

export const bookingsApi = {
  mine: (p: { scope?: string; page?: number; limit?: number }, signal?: AbortSignal) =>
    api<Page<Booking>>(`/bookings/me${qs(p)}`, { signal }),
  get: (id: string, signal?: AbortSignal) => api<{ booking: Booking }>(`/bookings/${id}`, { signal }),
  cancel: (id: string) => api<{ booking: Booking }>(`/bookings/${id}/cancel`, { method: 'POST' }),
};

export const adminApi = {
  stats: (signal?: AbortSignal) => api<AdminStats>('/admin/stats', { signal }),
  events: (p: { q?: string; status?: string; category?: string; sortBy?: string; sortOrder?: string; page?: number; limit?: number }, signal?: AbortSignal) =>
    api<Page<AdminEventItem>>(`/admin/events${qs(p)}`, { signal }),
  audit: (id: string, signal?: AbortSignal) => api<{ entries: AuditEntry[] }>(`/admin/events/${id}/audit`, { signal }),
};
