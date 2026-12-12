import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setBearer, setUnauthorizedHandler } from '@/api/client';
import { fail, mockApi, ok } from '../utils/render';

afterEach(() => {
  setBearer(null);
  setUnauthorizedHandler(null);
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('sends cookies, the CSRF header and the in-memory bearer token', async () => {
    const spy = mockApi(() => ok({ hello: 'world' }));
    setBearer('tok');
    await expect(api('/events', { method: 'POST', body: { a: 1 } })).resolves.toEqual({ hello: 'world' });
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe('/api/events');
    expect(init!.credentials).toBe('include');
    expect(init!.headers).toMatchObject({ 'X-Requested-With': 'eventra', Authorization: 'Bearer tok', 'Content-Type': 'application/json' });
    expect(init!.body).toBe('{"a":1}');
  });

  it('turns the error envelope into an ApiError with status and code', async () => {
    mockApi(() => fail(409, 'INSUFFICIENT_SEATS', 'Only 2 seats left.'));
    const err = await api('/events/e1/book', { method: 'POST', body: { tickets: 3 } }).catch((e: ApiError) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'INSUFFICIENT_SEATS', message: 'Only 2 seats left.' });
  });

  it('notifies the session on 401, except for a failed login', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    mockApi(() => fail(401, 'UNAUTHORIZED', 'Log in'));
    await api('/bookings/me').catch(() => {});
    await api('/auth/login', { method: 'POST', body: {} }).catch(() => {});
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('reports network failures in plain language', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await api('/events').catch((e: ApiError) => e);
    expect(err).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expect((err as ApiError).isNetwork).toBe(true);
  });
});
