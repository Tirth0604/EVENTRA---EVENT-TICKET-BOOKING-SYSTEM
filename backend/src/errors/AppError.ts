export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'DUPLICATE_EMAIL'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_TOKEN'
  | 'INVALID_RESET_TOKEN'
  | 'INVALID_VERIFICATION_TOKEN'
  | 'GOOGLE_LINK_REQUIRED'
  | 'GOOGLE_ACCOUNT_IN_USE'
  | 'PRICE_CHANGED'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'DUPLICATE_EVENT_CODE'
  | 'EVENT_NOT_FOUND'
  | 'EVENT_ALREADY_STARTED'
  | 'INVALID_TICKET_QUANTITY'
  | 'INSUFFICIENT_SEATS'
  | 'BOOKING_NOT_FOUND'
  | 'BOOKING_ALREADY_CANCELLED'
  | 'CANCELLATION_NOT_ALLOWED'
  | 'EVENT_HAS_ACTIVE_BOOKINGS'
  | 'RESCHEDULE_NOT_ALLOWED'
  | 'INVALID_SEAT_QUANTITY'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(code: ErrorCode, message: string, details?: unknown) {
    return new AppError(400, code, message, details);
  }
  static unauthorized(message = 'Authentication required.') {
    return new AppError(401, 'INVALID_TOKEN', message);
  }
  static forbidden(message = 'You do not have permission to perform this action.') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(code: ErrorCode, message: string) {
    return new AppError(404, code, message);
  }
  static conflict(code: ErrorCode, message: string, details?: unknown) {
    return new AppError(409, code, message, details);
  }
}
