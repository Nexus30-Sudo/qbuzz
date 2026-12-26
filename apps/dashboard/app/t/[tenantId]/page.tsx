'use client';

import { roleHasPermission, type Location, type Member } from '@qbuzz/contracts';
import { Alert, Badge, Card, PageHeader, Skeleton } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams } from 'next/navigation';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function Step({
  done,
  title,
  detail,
  href,
  cta,
}: {
  done: boolean;
  title: string;
  detail: string;
  href?: string;
  cta?: string;
}) {
  return (
    <li className="flex items-start gap-4 px-5 py-4">
      <span
        aria-hidden="true"
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-success text-white' : 'border-2 border-line-strong text-ink-subtle'}`}
      >
        {done ? '✓' : ''}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">
          {title}
          <span className="sr-only">{done ? ' (done)' : ' (to do)'}</span>
        </p>
        <p className="text-sm text-ink-muted">{detail}</p>
      </div>
      {href !== undefined && cta !== undefined ? (
        <Link href={href} className="shrink-0 text-sm font-semibold text-brand hover:underline">
          {cta}
        </Link>
      ) : null}
    </li>
  );
}

export default function OverviewPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canSeeTeam = membership !== undefined && roleHasPermission(membership.role, 'member.read');

  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?status=active&limit=100`),
  );
  const members = useResource(canSeeTeam ? `members:${tenantId}` : null, () =>
    api.get<Page<Member>>(`/v1/tenants/${tenantId}/members?limit=100`),
  );
  const firstName =
    state.status === 'signed-in' ? state.session.user.displayName.split(' ')[0] : '';

  return (
    <>
      <PageHeader
        title={`Welcome, ${firstName}`}
        description={`Here is where ${membership?.tenantName ?? 'your business'} stands.`}
      />
      {locations.error === undefined ? null : (
        <Alert tone="danger" title="Could not load your workspace" className="mb-6">
          {locations.error.message}
        </Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">Get set up</h2>
            <p className="text-sm text-ink-muted">A few steps before your first QR campaign.</p>
          </div>
          {locations.loading ? (
            <div className="flex flex-col gap-3 p-5">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : (
            <ol className="divide-y divide-line">
              <Step
                done={(locations.data?.items.length ?? 0) > 0}
                title="Add your locations"
                detail={`${locations.data?.items.length ?? 0} active location(s). QR codes and staff are tied to locations.`}
                href={`/t/${tenantId}/locations`}
                cta="Manage"
              />
              {canSeeTeam ? (
                <Step
                  done={(members.data?.items.length ?? 0) > 1}
                  title="Invite your team"
                  detail={`${members.data?.items.length ?? 0} member(s). Add marketers, branch managers and cashiers.`}
                  href={`/t/${tenantId}/team`}
                  cta="Invite"
                />
              ) : null}
            </ol>
          )}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">Coming next</h2>
            <Badge tone="info">Phase 1</Badge>
          </div>
          <p className="mt-2 text-sm text-ink-muted">
            QR campaigns, Spin &amp; Win, Scratch &amp; Win, Mystery Box, coupons, staff redemption,
            forms and private feedback are being built next. They are not available yet.
          </p>
        </Card>
      </div>
    </>
  );
}
