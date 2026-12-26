'use client';

import { AppShell, Badge, Button, Spinner, type NavItem } from '@qbuzz/ui';
import { useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { ROLE_LABELS } from '../../../lib/labels';

export default function TenantLayout({ children }: { children: ReactNode }) {
  const { state, signOut } = useSession();
  const { tenantId } = useParams<{ tenantId: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;

  useEffect(() => {
    if (state.status === 'signed-out')
      router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
    if (state.status === 'signed-in' && membership === undefined) router.replace('/');
  }, [state.status, membership, pathname, router]);

  if (state.status !== 'signed-in' || membership === undefined) {
    return (
      <div className="grid min-h-dvh place-items-center text-brand">
        <Spinner size="lg" label="Loading" />
      </div>
    );
  }

  const base = `/t/${tenantId}`;
  const nav: NavItem[] = [
    { href: base, label: 'Overview', current: pathname === base },
    {
      href: `${base}/campaigns`,
      label: 'Campaigns',
      current: pathname.startsWith(`${base}/campaigns`),
    },
    {
      href: `${base}/locations`,
      label: 'Locations',
      current: pathname.startsWith(`${base}/locations`),
    },
    { href: `${base}/team`, label: 'Team', current: pathname.startsWith(`${base}/team`) },
  ];

  return (
    <AppShell
      productLabel="Business"
      nav={nav}
      linkComponent={Link}
      topBar={
        <>
          <span className="hidden text-sm font-semibold text-ink sm:inline">
            {membership.tenantName}
          </span>
          <Badge tone="brand">{ROLE_LABELS[membership.role]}</Badge>
          {state.session.memberships.length > 1 ? (
            <Link href="/" className="text-sm font-medium text-brand hover:underline">
              Switch
            </Link>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut().then(() => router.replace('/sign-in'))}
          >
            Sign out
          </Button>
        </>
      }
    >
      {membership.tenantStatus === 'active' ? (
        children
      ) : (
        <div
          role="alert"
          className="rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm text-ink"
        >
          This business account is suspended. Contact QBUZZ support to restore access.
        </div>
      )}
    </AppShell>
  );
}
