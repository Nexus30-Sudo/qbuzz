import { AsyncLocalStorage } from 'node:async_hooks';
import type { ClientApp, PlatformRole, TenantRole } from '@qbuzz/contracts';
import type { Transaction } from '@qbuzz/db';

export interface AuthState {
  userId: string;
  sessionId: string;
  client: ClientApp;
  email: string;
  displayName: string;
  sessionExpiresAt: Date;
}

export interface TenantState {
  tenantId: string;
  membershipId: string;
  role: TenantRole;
  allLocations: boolean;
  locationIds: string[];
}

/** Per-request state, carried with AsyncLocalStorage so services need no plumbing parameters. */
export interface RequestState {
  traceId: string;
  ip: string | null;
  userAgent: string | null;
  auth?: AuthState;
  platformRole?: PlatformRole;
  tenant?: TenantState;
  /** The request's unit-of-work transaction (set by ApiInterceptor). */
  tx?: Transaction;
}

const storage = new AsyncLocalStorage<RequestState>();

export const RequestContext = {
  run<T>(state: RequestState, work: () => T): T {
    return storage.run(state, work);
  },
  get(): RequestState {
    const state = storage.getStore();
    if (state === undefined)
      throw new Error('No request context (code ran outside an HTTP request)');
    return state;
  },
  tx(): Transaction {
    const tx = RequestContext.get().tx;
    if (tx === undefined) throw new Error('No unit-of-work transaction for this request');
    return tx;
  },
  auth(): AuthState {
    const auth = RequestContext.get().auth;
    if (auth === undefined)
      throw new Error('Route requires authentication but no session was attached');
    return auth;
  },
  tenant(): TenantState {
    const tenant = RequestContext.get().tenant;
    if (tenant === undefined)
      throw new Error('Route requires a tenant context but none was attached');
    return tenant;
  },
};
