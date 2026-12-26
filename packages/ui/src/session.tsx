'use client';

import type { ClientApp, SessionResponse } from '@qbuzz/contracts';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ApiClient } from './api/client';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: SessionResponse };

interface SessionContextValue {
  state: SessionState;
  api: ApiClient;
  signIn: (email: string, password: string) => Promise<SessionResponse>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Loads the current session once (the CSRF token comes with it, so nothing is kept in
 * localStorage) and exposes sign-in/sign-out for one client app.
 */
export function SessionProvider({
  api,
  client,
  children,
}: {
  api: ApiClient;
  client: ClientApp;
  children: ReactNode;
}) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const apply = useCallback(
    (session: SessionResponse | null) => {
      api.setCsrfToken(session?.csrfToken ?? null);
      setState(session === null ? { status: 'signed-out' } : { status: 'signed-in', session });
    },
    [api],
  );

  const refresh = useCallback(async () => {
    try {
      apply(await api.get<SessionResponse>('/v1/auth/session'));
    } catch {
      // 401 (no session) and network errors both leave the user signed out.
      apply(null);
    }
  }, [api, apply]);

  useEffect(() => {
    let cancelled = false;
    api.get<SessionResponse>('/v1/auth/session').then(
      (session) => {
        if (!cancelled) apply(session);
      },
      () => {
        if (!cancelled) apply(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, apply]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const session = await api.post<SessionResponse>('/v1/auth/login', {
        email,
        password,
        client,
      });
      apply(session);
      return session;
    },
    [api, apply, client],
  );

  const signOut = useCallback(async () => {
    try {
      await api.post('/v1/auth/logout');
    } finally {
      apply(null);
    }
  }, [api, apply]);

  const value = useMemo(
    () => ({ state, api, signIn, signOut, refresh }),
    [state, api, signIn, signOut, refresh],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);
  if (context === null) throw new Error('useSession must be used inside <SessionProvider>');
  return context;
}

/**
 * Minimal data hook: loads on mount and whenever `key` changes; `reload` refetches and keeps the
 * previous data visible meanwhile. Pass key=null to skip loading.
 */
export function useResource<T>(key: string | null, load: () => Promise<T>) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    version: number;
    data?: T;
    error?: Error;
  } | null>(null);

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setResult({ key, version, data });
      },
      (error: unknown) => {
        if (!cancelled)
          setResult({
            key,
            version,
            error: error instanceof Error ? error : new Error(String(error)),
          });
      },
    );
    return () => {
      cancelled = true;
    };
    // `load` is intentionally excluded: callers pass inline closures that depend only on `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  const sameKey = result !== null && result.key === key;
  const current = sameKey && result.version === version;
  return {
    data: sameKey ? result.data : undefined,
    error: current ? result.error : undefined,
    loading: key !== null && !current,
    reload: () => setVersion((value) => value + 1),
  };
}
