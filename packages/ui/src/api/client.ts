/**
 * Browser API client shared by the web apps. Calls go to the app's own origin (/api/*), which
 * the Next.js app proxies to the API, so the session cookie stays first-party and host-only.
 */
import { CLIENT_HEADER, CSRF_HEADER, type ClientApp, type ProblemDetails } from '@qbuzz/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetails | null,
  ) {
    super(problem?.detail ?? problem?.title ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
  }

  get code(): string {
    return this.problem?.code ?? 'unknown_error';
  }

  /** Message for one field, e.g. fieldError('body.email'). */
  fieldError(path: string): string | undefined {
    return this.problem?.errors?.find((error) => error.path === path)?.message;
  }
}

export interface RequestOptions {
  idempotencyKey?: string;
  ifMatch?: number;
  signal?: AbortSignal;
}

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null && 'status' in value && 'code' in value;
}

export interface ApiClient {
  setCsrfToken(token: string | null): void;
  get<T>(path: string, options?: RequestOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  patch<T>(path: string, body: unknown, options?: RequestOptions): Promise<T>;
  put<T>(path: string, body: unknown, options?: RequestOptions): Promise<T>;
  newIdempotencyKey(): string;
}

export function createApiClient(options: { client: ClientApp; baseUrl?: string }): ApiClient {
  const baseUrl = options.baseUrl ?? '/api';
  let csrfToken: string | null = null;

  async function send<T>(
    method: string,
    path: string,
    body: unknown,
    request: RequestOptions = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      [CLIENT_HEADER]: options.client,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET' && csrfToken !== null) headers[CSRF_HEADER] = csrfToken;
    if (request.idempotencyKey !== undefined) headers['Idempotency-Key'] = request.idempotencyKey;
    if (request.ifMatch !== undefined) headers['If-Match'] = `"${request.ifMatch}"`;

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    });
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let payload: unknown = null;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }
    if (!response.ok) throw new ApiError(response.status, isProblem(payload) ? payload : null);
    return payload as T;
  }

  return {
    setCsrfToken(token) {
      csrfToken = token;
    },
    get: (path, request) => send('GET', path, undefined, request),
    post: (path, body, request) => send('POST', path, body, request),
    patch: (path, body, request) => send('PATCH', path, body, request),
    put: (path, body, request) => send('PUT', path, body, request),
    newIdempotencyKey: () => crypto.randomUUID(),
  };
}
