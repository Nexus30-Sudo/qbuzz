'use client';

import type { VoidRequest } from '@qbuzz/contracts';
import { createContext, useContext } from 'react';
import type { Page } from '../lib/campaigns';

/** What every Rewards tab shares: who may do what, branch time zones and waiting undo requests. */
export interface RewardsContextValue {
  tenantId: string;
  /** reward.read: report and vouchers. */
  canRead: boolean;
  /** reward.manage: cancel vouchers (owner, admin). */
  canManage: boolean;
  /** reward.reconcile: downloads (finance, owner, admin). */
  canReconcile: boolean;
  /** redemption.void.approve: undo requests. */
  canApprove: boolean;
  /** The signed-in person's name, to say "by you". */
  userName: string;
  /** A branch's time zone; days and times are shown as that branch sees them. */
  zoneOf: (locationId: string) => string;
  /** The time zone of most branches, for "today" and the report's periods. */
  defaultZone: string;
  pending: {
    data?: Page<VoidRequest> | undefined;
    error?: Error | undefined;
    loading: boolean;
    reload: () => void;
  };
}

export const RewardsContext = createContext<RewardsContextValue | null>(null);

export function useRewards(): RewardsContextValue {
  const value = useContext(RewardsContext);
  if (value === null) throw new Error('useRewards must be used inside the rewards layout');
  return value;
}
