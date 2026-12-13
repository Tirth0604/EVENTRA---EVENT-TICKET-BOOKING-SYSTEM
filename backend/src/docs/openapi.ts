/** OpenAPI 3.1 description of the Eventra API. Served at /api/docs (UI) and /api/docs.json. */
const err = (code: string, message: string) => ({
  description: message,
  content: { 'application/json': { example: { success: false, error: { code, message } } } },
});
const E = {
  400: err('VALIDATION_ERROR', 'Invalid input'),
  401: err('INVALID_TOKEN', 'Authentication required.'),
  403: err('FORBIDDEN', 'You do not have permission to perform this action.'),
  404: err('EVENT_NOT_FOUND', 'Event not found.'),
  429: err('RATE_LIMITED', 'Too many attempts.'),
};
const ok = (description: string, example: unknown) => ({
  description,
  content: {
    'application/json': { example: { success: true, message: description, data: example } },
  },
});
const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};
const pageParams = [
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 12 } },
];
const security = [{ bearerAuth: [] }, { cookieAuth: [] }];

const eventExample = {
  id: '6d1f8c1e-1d7a-4b8e-9b0f-1c2d3e4f5a6b',
  eventCode: 'NEON-NIGHTS',
  name: 'Neon Nights Music Festival',
  description: 'Two stages, fourteen artists…',
  venue: 'Mahalaxmi Racecourse',
  city: 'Mumbai',
  category: 'FESTIVAL',
  startsAt: '2026-12-21T10:30:00.000Z',
  ticketPrice: 349900,
  totalSeats: 1200,
  seatsAvailable: 1180,
  imageUrl: 'https://images.unsplash.com/photo-…',
  status: 'AVAILABLE',
  isBookable: true,
  createdAt: '2026-12-12T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
};
const bookingExample = {
  id: 'a3c1…',
  bookingReference: 'EVN-7KQ2M9XA',
  tickets: 3,
  unitTicketPrice: 50000,
  totalPrice: 150000,
  status: 'CONFIRMED',
  bookedAt: '2026-12-12T10:05:00.000Z',
  cancelledAt: null,
  canCancel: true,
  event: {
    id: '6d1f…',
    eventCode: 'NEON-NIGHTS',
    name: 'Neon Nights Music Festival',
    venue: 'Mahalaxmi Racecourse',
    city: 'Mumbai',
    category: 'FESTIVAL',
    startsAt: '2026-12-21T10:30:00.000Z',
    imageUrl: null,
    seatsAvailable: 7,
    isDeleted: false,
    hasStarted: false,
  },
};
const pagination = { page: 1, limit: 12, total: 1, totalPages: 1 };
const eventBody = {
  type: 'object',
  required: [
    'eventCode',
    'name',
    'venue',
    'city',
    'category',
    'startsAt',
    'ticketPrice',
    'totalSeats',
  ],
  properties: {
    eventCode: {
      type: 'string',
      example: 'NEON-NIGHTS',
      description: 'Trimmed and upper-cased; 3–20 of A–Z, 0–9, dash; unique.',
    },
    name: { type: 'string', example: 'Neon Nights Music Festival' },
    venue: { type: 'string', example: 'Mahalaxmi Racecourse' },
    city: {
      type: 'string',
      example: 'Mumbai',
      description: 'Normalised to title case ("navi mumbai" -> "Navi Mumbai").',
    },
    category: {
      type: 'string',
      enum: [
        'CONCERT',
        'CONFERENCE',
        'SPORTS',
        'THEATRE',
        'MUSIC',
        'TECHNOLOGY',
        'WORKSHOP',
        'FESTIVAL',
        'COMEDY',
        'ART_CULTURE',
      ],
    },
    startsAt: { type: 'string', format: 'date-time', example: '2026-12-21T16:00:00+05:30' },
    ticketPrice: {
      type: 'integer',
      minimum: 0,
      example: 349900,
      description: 'Paise (₹3,499.00).',
    },
    totalSeats: { type: 'integer', minimum: 1, maximum: 1000000, example: 1200 },
    description: { type: 'string', nullable: true },
    imageUrl: { type: 'string', format: 'uri', nullable: true },
  },
};

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'Eventra API',
    version: '1.0.0',
    description:
      'Event discovery and ticket booking. **Money is integer paise** (₹499.00 = 49900). Timestamps are ISO 8601 UTC. ' +
      'Authenticate with `Authorization: Bearer <token>` or the `eventra_session` HttpOnly cookie (cookie-authenticated ' +
      'state-changing requests must send `X-Requested-With: eventra`). All responses use the envelope ' +
      '`{ success, message, data }` or `{ success: false, error: { code, message, details? } }`.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'eventra_session' },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Liveness',
        responses: { 200: ok('OK', { status: 'ok' }) },
      },
    },
    '/ready': {
      get: {
        tags: ['System'],
        summary: 'Database readiness',
        responses: {
          200: ok('OK', { status: 'ready', database: 'up' }),
          503: err('SERVICE_UNAVAILABLE', 'Database unavailable.'),
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a USER account (role cannot be chosen)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              example: { name: 'Asha Rao', email: 'asha@example.com', password: 'Str0ngPass!' },
            },
          },
        },
        responses: {
          201: ok('Account created successfully', {
            user: { id: 'uuid', name: 'Asha Rao', email: 'asha@example.com', role: 'USER' },
          }),
          400: E[400],
          409: err('DUPLICATE_EMAIL', 'An account with this email already exists.'),
          429: E[429],
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in; returns a JWT and sets an HttpOnly session cookie',
        requestBody: {
          required: true,
          content: {
            'application/json': { example: { email: 'asha@example.com', password: 'Str0ngPass!' } },
          },
        },
        responses: {
          200: ok('Logged in successfully', {
            user: { id: 'uuid', role: 'USER' },
            token: 'eyJ…',
            expiresAt: '2026-12-12T12:00:00.000Z',
          }),
          400: E[400],
          401: err('INVALID_CREDENTIALS', 'Invalid email or password.'),
          429: E[429],
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary:
          'Revoke this session on the server (the bearer token stops working) and clear the cookie',
        responses: { 200: ok('Logged out', null) },
      },
    },
    '/auth/verify-email': {
      post: {
        tags: ['Auth'],
        summary: 'Confirm an email address with the single-use token from the emailed link (24 h)',
        requestBody: { content: { 'application/json': { example: { token: '…' } } } },
        responses: {
          200: ok('Email address confirmed', null),
          400: err(
            'INVALID_VERIFICATION_TOKEN',
            'This confirmation link is invalid or has expired.',
          ),
        },
      },
    },
    '/auth/resend-verification': {
      post: {
        tags: ['Auth'],
        summary: 'Email a new confirmation link to the signed-in user, if still unverified',
        security,
        responses: {
          200: ok('If your address still needs confirming, a new link is on its way.', null),
          401: E[401],
        },
      },
    },
    '/auth/google/link': {
      post: {
        tags: ['Auth'],
        summary: 'Connect a Google account to the signed-in user',
        security,
        requestBody: { content: { 'application/json': { example: { credential: 'eyJ…' } } } },
        responses: {
          200: ok('Google sign-in connected', { user: { googleLinked: true } }),
          401: E[401],
          409: err(
            'GOOGLE_ACCOUNT_IN_USE',
            'That Google account is already connected to another Eventra account.',
          ),
        },
      },
    },
    '/admin/events/{id}/audit': {
      get: {
        tags: ['Admin'],
        summary:
          'Audit trail for an event (ADMIN): who created, edited, added seats to or deleted it',
        security,
        parameters: [idParam],
        responses: {
          200: ok('OK', {
            entries: [
              {
                action: 'EVENT_UPDATED',
                changes: { ticketPrice: { from: 50000, to: 60000 } },
                actor: { email: 'admin@example.com' },
              },
            ],
          }),
          401: E[401],
          403: E[403],
        },
      },
    },
    '/auth/google': {
      post: {
        tags: ['Auth'],
        summary:
          'Sign in with a Google Identity Services ID token (creates a USER account on first use)',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['credential'],
                properties: { credential: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: ok('Signed in with Google', { user: { id: 'uuid', role: 'USER' }, token: 'eyJ…' }),
          401: E[401],
          403: E[403],
          409: err(
            'GOOGLE_LINK_REQUIRED',
            'An account already uses this email. Log in with your password, then connect Google from your account page.',
          ),
          503: err('SERVICE_UNAVAILABLE', 'Google sign-in is not configured.'),
        },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary:
          'Email a single-use reset link (30 min). Same answer whether or not the account exists.',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email'],
                properties: { email: { type: 'string', format: 'email' } },
              },
            },
          },
        },
        responses: {
          200: ok(
            'If an account exists for that email, a reset link is on its way. It can take a few minutes to arrive.',
            null,
          ),
          400: E[400],
          429: E[429],
        },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Set a new password with a reset token; signs out existing sessions',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['token', 'password'],
                properties: { token: { type: 'string' }, password: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: ok('Password updated. You can now log in with your new password.', null),
          400: err(
            'INVALID_RESET_TOKEN',
            'This reset link is invalid or has expired. Please request a new one.',
          ),
        },
      },
    },
    '/auth/change-password': {
      post: {
        tags: ['Auth'],
        summary:
          'Change password (current password required unless the account has none); returns a fresh session',
        security,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['newPassword'],
                properties: {
                  currentPassword: { type: 'string' },
                  newPassword: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: ok('Password changed', { token: 'eyJ…' }),
          400: err('INVALID_CREDENTIALS', 'Your current password is incorrect.'),
          401: E[401],
        },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current user',
        security,
        responses: { 200: ok('OK', { user: { id: 'uuid', role: 'USER' } }), 401: E[401] },
      },
    },
    '/events': {
      get: {
        tags: ['Events'],
        summary: 'Upcoming events (sorted by start time, includes sold-out, excludes deleted/past)',
        security,
        parameters: pageParams,
        responses: {
          200: ok('OK', { items: [eventExample], pagination }),
          400: E[400],
          401: E[401],
        },
      },
      post: {
        tags: ['Events'],
        summary: 'Create event (ADMIN)',
        security,
        requestBody: { required: true, content: { 'application/json': { schema: eventBody } } },
        responses: {
          201: ok('Event created successfully', { event: eventExample }),
          400: E[400],
          401: E[401],
          403: E[403],
          409: err('DUPLICATE_EVENT_CODE', 'An event with this event code already exists.'),
        },
      },
    },
    '/events/cities': {
      get: {
        tags: ['Events'],
        summary: 'Cities with upcoming events, busiest first',
        security,
        responses: { 200: ok('OK', { cities: [{ city: 'Mumbai', count: 9 }] }), 401: E[401] },
      },
    },
    '/events/search': {
      get: {
        tags: ['Events'],
        summary: 'Search upcoming events (AND semantics)',
        security,
        description:
          'Date-only values (YYYY-MM-DD) are whole days in Asia/Kolkata, inclusive on both ends. Full ISO timestamps are exact, inclusive instants. Prices are paise, inclusive.',
        parameters: [
          {
            name: 'q',
            in: 'query',
            description: 'Keyword in name or venue',
            schema: { type: 'string' },
          },
          { name: 'name', in: 'query', schema: { type: 'string' } },
          { name: 'venue', in: 'query', schema: { type: 'string' } },
          {
            name: 'city',
            in: 'query',
            description: "Matches the event's city field, case-insensitively",
            schema: { type: 'string', example: 'Mumbai' },
          },
          {
            name: 'available',
            in: 'query',
            description: 'true hides sold-out events',
            schema: { type: 'boolean' },
          },
          { name: 'category', in: 'query', schema: { type: 'string', example: 'CONCERT' } },
          { name: 'startDate', in: 'query', schema: { type: 'string', example: '2026-12-20' } },
          { name: 'endDate', in: 'query', schema: { type: 'string', example: '2026-12-31' } },
          { name: 'minPrice', in: 'query', schema: { type: 'integer', example: 50000 } },
          { name: 'maxPrice', in: 'query', schema: { type: 'integer', example: 250000 } },
          {
            name: 'sortBy',
            in: 'query',
            schema: { type: 'string', enum: ['startsAt', 'ticketPrice', 'name', 'seatsAvailable'] },
          },
          { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          ...pageParams,
        ],
        responses: {
          200: ok('OK', { items: [eventExample], pagination }),
          400: E[400],
          401: E[401],
        },
      },
    },
    '/events/{id}': {
      get: {
        tags: ['Events'],
        summary: 'Event details',
        security,
        parameters: [idParam],
        responses: { 200: ok('OK', { event: eventExample }), 401: E[401], 404: E[404] },
      },
      put: {
        tags: ['Events'],
        summary: 'Update event (ADMIN, partial). Seats cannot be changed here.',
        security,
        parameters: [idParam],
        requestBody: {
          required: true,
          content: { 'application/json': { example: { name: 'New name', ticketPrice: 59900 } } },
        },
        responses: {
          200: ok('Event updated successfully', { event: eventExample }),
          400: E[400],
          401: E[401],
          403: E[403],
          404: E[404],
          409: err('DUPLICATE_EVENT_CODE | RESCHEDULE_NOT_ALLOWED', 'Conflict'),
        },
      },
      delete: {
        tags: ['Events'],
        summary: 'Soft-delete event (ADMIN). Blocked while confirmed bookings exist.',
        security,
        parameters: [idParam],
        responses: {
          200: ok('Event deleted successfully', null),
          401: E[401],
          403: E[403],
          404: E[404],
          409: err(
            'EVENT_HAS_ACTIVE_BOOKINGS',
            'This event has 3 confirmed bookings and cannot be deleted.',
          ),
        },
      },
    },
    '/events/{id}/book': {
      post: {
        tags: ['Bookings'],
        summary:
          'Book tickets (atomic; price from the database; quantity limited only by available seats)',
        description:
          'Send an Idempotency-Key header (8-100 of A-Z a-z 0-9 _ -) to make retries safe: repeating a request with the same key ' +
          'returns the original booking with `Idempotent-Replayed: true`. Optional `expectedUnitPrice` (paise) is the price the ' +
          'customer reviewed; if the price has changed the booking is refused with PRICE_CHANGED and the new price.',
        security,
        parameters: [
          idParam,
          {
            name: 'Idempotency-Key',
            in: 'header',
            required: false,
            schema: { type: 'string', example: '3f9c2a8e-retry-safe' },
          },
        ],
        requestBody: {
          required: true,
          content: { 'application/json': { example: { tickets: 2, expectedUnitPrice: 349900 } } },
        },
        responses: {
          201: ok('Booking confirmed successfully', { booking: bookingExample }),
          400: err('INVALID_TICKET_QUANTITY', 'Tickets must be a whole number of at least 1.'),
          401: E[401],
          404: E[404],
          409: err(
            'INSUFFICIENT_SEATS | EVENT_ALREADY_STARTED | PRICE_CHANGED | IDEMPOTENCY_KEY_REUSED',
            'Only 3 tickets are currently available.',
          ),
        },
      },
    },
    '/events/{id}/add-seats': {
      post: {
        tags: ['Events'],
        summary: 'Add seats (ADMIN) — increases total and available seats atomically',
        security,
        parameters: [idParam],
        requestBody: {
          required: true,
          content: { 'application/json': { example: { seats: 50 } } },
        },
        responses: {
          200: ok('50 seats added', { event: eventExample }),
          400: err('INVALID_SEAT_QUANTITY', 'Seats must be a whole number between 1 and 1000000.'),
          401: E[401],
          403: E[403],
          404: E[404],
        },
      },
    },
    '/bookings/me': {
      get: {
        tags: ['Bookings'],
        summary: "Caller's bookings (newest first)",
        security,
        parameters: [
          {
            name: 'scope',
            in: 'query',
            schema: { type: 'string', enum: ['all', 'upcoming', 'past', 'cancelled'] },
          },
          ...pageParams,
        ],
        responses: { 200: ok('OK', { items: [bookingExample], pagination }), 401: E[401] },
      },
    },
    '/bookings/{id}': {
      get: {
        tags: ['Bookings'],
        summary: 'Booking details (owner only; others get 404)',
        security,
        parameters: [idParam],
        responses: {
          200: ok('OK', { booking: bookingExample }),
          401: E[401],
          404: err('BOOKING_NOT_FOUND', 'Booking not found.'),
        },
      },
    },
    '/bookings/{id}/cancel': {
      post: {
        tags: ['Bookings'],
        summary: 'Cancel a booking before the event starts (owner only)',
        security,
        parameters: [idParam],
        responses: {
          200: ok('Booking cancelled. Tickets have been returned to availability.', {
            booking: { ...bookingExample, status: 'CANCELLED', canCancel: false },
          }),
          401: E[401],
          404: err('BOOKING_NOT_FOUND', 'Booking not found.'),
          409: err(
            'BOOKING_ALREADY_CANCELLED | CANCELLATION_NOT_ALLOWED',
            'This booking has already been cancelled.',
          ),
        },
      },
    },
    '/admin/stats': {
      get: {
        tags: ['Admin'],
        summary: 'Dashboard statistics (ADMIN)',
        security,
        responses: {
          200: ok('OK', {
            totalEvents: 22,
            upcomingEvents: 20,
            pastEvents: 2,
            soldOutEvents: 1,
            availableSeats: 21000,
            confirmedTickets: 310,
            cancelledBookings: 6,
            confirmedBookingValue: 51234500,
          }),
          401: E[401],
          403: E[403],
        },
      },
    },
    '/admin/events': {
      get: {
        tags: ['Admin'],
        summary: 'All non-deleted events incl. past, with booking counts (ADMIN)',
        security,
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          {
            name: 'status',
            in: 'query',
            schema: { type: 'string', enum: ['all', 'upcoming', 'past'] },
          },
          ...pageParams,
        ],
        responses: {
          200: ok('OK', {
            items: [{ ...eventExample, confirmedTickets: 20, confirmedBookings: 8 }],
            pagination,
          }),
          401: E[401],
          403: E[403],
        },
      },
    },
  },
};
