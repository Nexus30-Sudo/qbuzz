import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from '../src/api/client';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status }));
  });
  return calls;
}

describe('API client', () => {
  it('sends the client header on reads and CSRF, Idempotency-Key and If-Match on writes', async () => {
    const calls = stubFetch(200, { ok: true });
    const api = createApiClient({ client: 'dashboard' });
    await api.get('/v1/auth/session');
    api.setCsrfToken('csrf-123');
    await api.patch(
      '/v1/tenants/t/locations/l',
      { name: 'x' },
      { ifMatch: 3, idempotencyKey: 'k-1' },
    );

    const readHeaders = calls[0]?.init.headers as Record<string, string>;
    expect(calls[0]?.url).toBe('/api/v1/auth/session');
    expect(readHeaders['x-qbuzz-client']).toBe('dashboard');
    expect(readHeaders['x-csrf-token']).toBeUndefined();

    const writeHeaders = calls[1]?.init.headers as Record<string, string>;
    expect(writeHeaders['x-csrf-token']).toBe('csrf-123');
    expect(writeHeaders['Idempotency-Key']).toBe('k-1');
    expect(writeHeaders['If-Match']).toBe('"3"');
    expect(calls[1]?.init.credentials).toBe('same-origin');
  });

  it('sends PUT with its body, CSRF token and If-Match', async () => {
    const calls = stubFetch(200, { id: 'c' });
    const api = createApiClient({ client: 'dashboard' });
    api.setCsrfToken('csrf-9');
    await api.put('/v1/tenants/t/campaigns/c/appearance', { style: 'royal' }, { ifMatch: 7 });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(calls[0]?.init.method).toBe('PUT');
    expect(calls[0]?.init.body).toBe('{"style":"royal"}');
    expect(headers['x-csrf-token']).toBe('csrf-9');
    expect(headers['If-Match']).toBe('"7"');
  });

  it('turns problem details into ApiError with field messages', async () => {
    stubFetch(422, {
      type: 'urn:qbuzz:problem:validation_failed',
      title: 'Validation failed',
      status: 422,
      code: 'validation_failed',
      errors: [{ path: 'body.email', message: 'Invalid email' }],
    });
    const api = createApiClient({ client: 'admin' });
    const error = await api.post('/v1/auth/login', {}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('validation_failed');
    expect((error as ApiError).fieldError('body.email')).toBe('Invalid email');
  });

  it('handles empty 204 responses', async () => {
    stubFetch(204, null);
    await expect(
      createApiClient({ client: 'staff' }).post('/v1/auth/logout'),
    ).resolves.toBeUndefined();
  });
});
