'use client';

/**
 * Where this staff member is working: which business and which branch. Chosen once (or picked
 * automatically when there is only one) and remembered on this device, so the counter opens
 * straight on the redeem screen next time.
 */
import { can, roleHasPermission, type Location, type MembershipSummary } from '@qbuzz/contracts';
import { useSession } from '@qbuzz/ui/session';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

const STORAGE_KEY = 'qbz-counter';

interface Saved {
  tenantId?: string;
  locationId?: string;
}

function readSaved(): Saved {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return {};
    const { tenantId, locationId } = value as Record<string, unknown>;
    return {
      ...(typeof tenantId === 'string' ? { tenantId } : {}),
      ...(typeof locationId === 'string' ? { locationId } : {}),
    };
  } catch {
    return {};
  }
}

function save(value: Saved): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage can be blocked; the choice still holds until the page is closed.
  }
}

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export type CounterState =
  | { status: 'loading' }
  | { status: 'signed-out' }
  /** Signed in, but no business lets this person use the counter. */
  | { status: 'no-access' }
  | { status: 'choose-business'; memberships: MembershipSummary[] }
  | { status: 'choose-branch'; membership: MembershipSummary; branches: Location[] }
  | { status: 'error'; message: string; retry: () => void }
  | {
      status: 'ready';
      membership: MembershipSummary;
      branch: Location;
      branches: Location[];
      /** May approve undos (voids) at this branch. */
      canApprove: boolean;
    };

interface CounterValue {
  state: CounterState;
  userName: string;
  chooseBusiness: (tenantId: string) => void;
  chooseBranch: (locationId: string) => void;
  /** Forget the branch (and the business when there are several) and ask again. */
  changeBranch: () => void;
  /** More than one business or branch to choose from. */
  canChange: boolean;
}

const CounterContext = createContext<CounterValue | null>(null);

export function CounterProvider({ children }: { children: ReactNode }) {
  const { state: session, api } = useSession();
  // Read once on the client. Server and first client render agree anyway: both show a spinner
  // until the session has loaded.
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [branches, setBranches] = useState<{ tenantId: string; items: Location[] } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const memberships = useMemo(
    () =>
      session.status === 'signed-in'
        ? session.session.memberships.filter(
            (membership) =>
              membership.tenantStatus === 'active' &&
              roleHasPermission(membership.role, 'staff_portal.access'),
          )
        : [],
    [session],
  );
  const membership =
    memberships.length === 1
      ? memberships[0]
      : memberships.find((item) => item.tenantId === saved.tenantId);

  useEffect(() => {
    if (membership === undefined) return;
    let cancelled = false;
    api
      .get<Page<Location>>(`/v1/tenants/${membership.tenantId}/locations?status=active&limit=100`)
      .then(
        (page) => {
          if (cancelled) return;
          setFailure(null);
          setBranches({ tenantId: membership.tenantId, items: page.items });
        },
        () => {
          if (!cancelled) setFailure('We could not load your branches. Check the connection.');
        },
      );
    return () => {
      cancelled = true;
    };
  }, [api, membership, attempt]);

  const update = useCallback((next: Saved) => {
    setSaved(next);
    save(next);
  }, []);

  const state = useMemo<CounterState>(() => {
    if (session.status === 'loading') return { status: 'loading' };
    if (session.status === 'signed-out') return { status: 'signed-out' };
    if (memberships.length === 0) return { status: 'no-access' };
    if (membership === undefined) return { status: 'choose-business', memberships };
    if (failure !== null) {
      return {
        status: 'error',
        message: failure,
        retry: () => {
          setFailure(null);
          setAttempt((value) => value + 1);
        },
      };
    }
    if (branches === null || branches.tenantId !== membership.tenantId)
      return { status: 'loading' };
    const branch =
      branches.items.length === 1
        ? branches.items[0]
        : branches.items.find((item) => item.id === saved.locationId);
    if (branch === undefined) {
      return { status: 'choose-branch', membership, branches: branches.items };
    }
    return {
      status: 'ready',
      membership,
      branch,
      branches: branches.items,
      canApprove: can(membership, 'redemption.void.approve', { locationId: branch.id }),
    };
  }, [session.status, memberships, membership, failure, branches, saved.locationId]);

  const value = useMemo<CounterValue>(
    () => ({
      state,
      userName: session.status === 'signed-in' ? session.session.user.displayName : '',
      chooseBusiness: (tenantId) => update({ tenantId }),
      chooseBranch: (locationId) => update({ ...saved, locationId }),
      changeBranch: () =>
        update(
          memberships.length > 1 ? {} : { ...(saved.tenantId ? { tenantId: saved.tenantId } : {}) },
        ),
      canChange: memberships.length > 1 || (branches !== null && branches.items.length > 1),
    }),
    [state, session, update, saved, memberships.length, branches],
  );

  return <CounterContext.Provider value={value}>{children}</CounterContext.Provider>;
}

export function useCounter(): CounterValue {
  const value = useContext(CounterContext);
  if (value === null) throw new Error('useCounter must be used inside CounterProvider');
  return value;
}
