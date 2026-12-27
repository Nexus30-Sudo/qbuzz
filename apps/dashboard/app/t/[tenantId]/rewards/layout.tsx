'use client';

import { roleHasPermission, type Location, type VoidRequest } from '@qbuzz/contracts';
import { PageHeader } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { RewardsContext, type RewardsContextValue } from '../../../../components/rewards-context';
import type { Page } from '../../../../lib/campaigns';

function mostCommon(values: readonly string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export default function RewardsLayout({ children }: { children: ReactNode }) {
  const { tenantId } = useParams<{ tenantId: string }>();
  const pathname = usePathname();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const can = (permission: Parameters<typeof roleHasPermission>[1]) =>
    membership !== undefined && roleHasPermission(membership.role, permission);
  const canApprove = can('redemption.void.approve');

  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );
  const pending = useResource(canApprove ? `void-requests:pending:${tenantId}` : null, () =>
    api.get<Page<VoidRequest>>(`/v1/tenants/${tenantId}/void-requests?status=pending&limit=100`),
  );

  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = new Map((locations.data?.items ?? []).map((l) => [l.id, l.timezone]));
  const defaultZone = mostCommon([...zones.values()]) ?? browserZone;
  const value: RewardsContextValue = {
    tenantId,
    canRead: can('reward.read'),
    canManage: can('reward.manage'),
    canReconcile: can('reward.reconcile'),
    canApprove,
    userName: state.status === 'signed-in' ? state.session.user.displayName : '',
    zoneOf: (locationId) => zones.get(locationId) ?? defaultZone,
    defaultZone,
    pending,
  };

  const base = `/t/${tenantId}/rewards`;
  const waiting = pending.data?.items.length ?? 0;
  const tabs = [
    { href: base, label: 'Report', current: pathname === base, shown: value.canRead },
    {
      href: `${base}/vouchers`,
      label: 'Vouchers',
      current: pathname.startsWith(`${base}/vouchers`),
      shown: value.canRead,
    },
    {
      href: `${base}/undo-requests`,
      label: 'Undo requests',
      current: pathname.startsWith(`${base}/undo-requests`),
      shown: canApprove,
      badge:
        waiting === 0 ? undefined : `${waiting}${pending.data?.nextCursor === null ? '' : '+'}`,
    },
  ].filter((tab) => tab.shown);

  return (
    <RewardsContext.Provider value={value}>
      <PageHeader
        title="Rewards"
        description="Vouchers your customers won, and what happened to them."
      />
      <nav
        aria-label="Rewards"
        className="mb-6 flex gap-1 rounded-xl bg-surface-sunken p-1 sm:inline-flex"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.current ? 'page' : undefined}
            className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm whitespace-nowrap sm:flex-none sm:px-5 ${
              tab.current
                ? 'bg-surface font-bold text-ink shadow-sm'
                : 'font-semibold text-ink-muted hover:text-ink'
            }`}
          >
            {tab.label}
            {tab.badge === undefined ? null : (
              <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">
                <span className="sr-only">, </span>
                {tab.badge}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </Link>
        ))}
      </nav>
      {children}
    </RewardsContext.Provider>
  );
}
