'use client';

import { roleHasPermission, type Location } from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  GAME_NAMES,
  STATUS_LABELS,
  STATUS_TONES,
  type Campaign,
  type Page,
} from '../../../../lib/campaigns';

export default function CampaignsPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const router = useRouter();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canEdit = membership !== undefined && roleHasPermission(membership.role, 'campaign.edit');
  const campaigns = useResource(`campaigns:${tenantId}`, () =>
    api.get<Page<Campaign>>(`/v1/tenants/${tenantId}/campaigns?limit=100`),
  );
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );
  const locationName = (id: string) =>
    locations.data?.items.find((location) => location.id === id)?.name ?? '';
  // Newest first (ids are time-ordered).
  const items = [...(campaigns.data?.items ?? [])].reverse();
  const newCampaign = () => router.push(`/t/${tenantId}/campaigns/new`);

  return (
    <>
      <PageHeader
        title="Campaigns"
        description="QR campaigns your customers play. Spin & Win runs in demo mode for now: prize stock is simulated and wins give practice vouchers, not real rewards."
        actions={canEdit ? <Button onClick={newCampaign}>New campaign</Button> : undefined}
      />
      {campaigns.loading && campaigns.data === undefined ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : campaigns.error !== undefined ? (
        <Alert tone="danger" title="Could not load campaigns">
          {campaigns.error.message}
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          title="No campaigns yet"
          description="Build a Spin & Win wheel, publish it and put its QR code on the counter."
          action={canEdit ? <Button onClick={newCampaign}>New campaign</Button> : undefined}
        />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((campaign) => (
              <li key={campaign.id}>
                <Link
                  href={`/t/${tenantId}/campaigns/${campaign.id}`}
                  className="flex flex-wrap items-center gap-4 px-5 py-4 hover:bg-surface-sunken focus-visible:bg-surface-sunken"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{campaign.name}</p>
                    <p className="text-sm text-ink-muted">
                      {[GAME_NAMES[campaign.gameType], locationName(campaign.locationId)]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <p className="text-sm text-ink-muted">
                    {campaign.stats.plays} plays · {campaign.stats.wins} prizes
                  </p>
                  <Badge tone={STATUS_TONES[campaign.status]}>
                    {STATUS_LABELS[campaign.status]}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
