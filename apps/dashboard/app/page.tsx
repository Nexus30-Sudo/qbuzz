'use client';

import { Badge, Card, FocusLayout, Spinner } from '@qbuzz/ui';
import { useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ROLE_LABELS } from '../lib/labels';

/** Entry point: sends signed-out visitors to sign-in and single-business users straight in. */
export default function HomePage() {
  const { state, signOut } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (state.status === 'signed-out') router.replace('/sign-in');
    if (state.status === 'signed-in' && state.session.memberships.length === 1) {
      router.replace(`/t/${state.session.memberships[0]?.tenantId ?? ''}`);
    }
  }, [state, router]);

  if (state.status !== 'signed-in' || state.session.memberships.length === 1) {
    return (
      <div className="grid min-h-dvh place-items-center text-brand">
        <Spinner size="lg" label="Loading your workspace" />
      </div>
    );
  }

  return (
    <FocusLayout
      footer={
        <button
          type="button"
          className="font-medium text-brand hover:underline"
          onClick={() => void signOut()}
        >
          Sign out
        </button>
      }
    >
      <Card className="p-6 shadow-lg">
        <h1 className="text-xl font-bold text-ink">Choose a business</h1>
        <p className="mt-1 text-sm text-ink-muted">
          You belong to more than one business on QBUZZ.
        </p>
        <ul className="mt-5 flex flex-col gap-2">
          {state.session.memberships.map((membership) => (
            <li key={membership.tenantId}>
              <Link
                href={`/t/${membership.tenantId}`}
                className="flex items-center justify-between rounded-lg border border-line px-4 py-3 transition-colors hover:border-brand hover:bg-brand-soft"
              >
                <span className="font-semibold text-ink">{membership.tenantName}</span>
                <span className="flex items-center gap-2">
                  {membership.tenantStatus === 'active' ? null : (
                    <Badge tone="warning">Suspended</Badge>
                  )}
                  <Badge tone="brand">{ROLE_LABELS[membership.role]}</Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </FocusLayout>
  );
}
