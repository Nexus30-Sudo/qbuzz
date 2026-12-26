'use client';

import type { Location, MembershipSummary } from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, Logo, Skeleton, Spinner } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function Branches({ membership }: { membership: MembershipSummary }) {
  const { api } = useSession();
  const locations = useResource(`staff-locations:${membership.tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${membership.tenantId}/locations?status=active&limit=100`),
  );
  return (
    <section aria-labelledby={`tenant-${membership.tenantId}`} className="mb-6">
      <h2
        id={`tenant-${membership.tenantId}`}
        className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted"
      >
        {membership.tenantName}
      </h2>
      {locations.loading ? (
        <Skeleton className="h-20" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {locations.data?.items.map((location) => (
            <li key={location.id}>
              <Card className="p-4">
                <p className="font-semibold text-ink">{location.name}</p>
                <p className="text-sm text-ink-muted">
                  {location.code}
                  {location.address.city === null ? '' : ` · ${location.address.city}`}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Mobile-first staff home. Redemption (scan/enter voucher, preview, confirm) ships in Phase 1. */
export default function StaffHome() {
  const { state, signOut } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (state.status === 'signed-out') router.replace('/sign-in');
  }, [state.status, router]);

  if (state.status !== 'signed-in') {
    return (
      <div className="grid min-h-dvh place-items-center text-brand">
        <Spinner size="lg" label="Loading" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex h-16 items-center justify-between border-b border-line bg-surface px-4">
        <span className="flex items-center gap-2">
          <Logo />
          <Badge tone="brand">Staff</Badge>
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void signOut().then(() => router.replace('/sign-in'))}
        >
          Sign out
        </Button>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Hello, {state.session.user.displayName.split(' ')[0]}
        </h1>
        <p className="mb-6 mt-1 text-sm text-ink-muted">Your branches</p>
        {state.session.memberships.map((membership) => (
          <Branches key={membership.tenantId} membership={membership} />
        ))}
        <Alert tone="info" title="Reward redemption is coming in Phase 1">
          You will scan or type a customer’s voucher code here, see what it is worth, and confirm
          the redemption. Nothing to do yet.
        </Alert>
      </main>
    </div>
  );
}
