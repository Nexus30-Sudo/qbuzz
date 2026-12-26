'use client';

import { platformRoleHasPermission, type Tenant } from '@qbuzz/contracts';
import { Alert, Badge, Button, Card, CardHeader, PageHeader, Skeleton, TextField } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

export default function TenantDetailPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { api, state } = useSession();
  const role = state.status === 'signed-in' ? state.session.platformRole : null;
  const canManage = role !== null && platformRoleHasPermission(role, 'platform.tenant.manage');
  const tenant = useResource(`tenant:${tenantId}`, () =>
    api.get<Tenant>(`/v1/admin/tenants/${tenantId}`),
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function changeStatus(status: 'active' | 'suspended') {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/v1/admin/tenants/${tenantId}/status`, { status, reason });
      setReason('');
      tenant.reload();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? (caught.fieldError('body.reason') ?? caught.message)
          : 'Could not change the status.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (tenant.loading && tenant.data === undefined) return <Skeleton className="h-48" />;
  if (tenant.data === undefined) {
    return (
      <Alert tone="danger" title="Tenant not found">
        <Link href="/tenants" className="font-semibold text-brand">
          Back to tenants
        </Link>
      </Alert>
    );
  }
  const data = tenant.data;
  const suspended = data.status === 'suspended';

  return (
    <>
      <PageHeader
        title={data.name}
        description={`Slug ${data.slug}`}
        actions={<Badge tone={suspended ? 'warning' : 'success'}>{data.status}</Badge>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Profile" />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-5 text-sm">
            <dt className="text-ink-muted">Country</dt>
            <dd className="font-medium text-ink">{data.countryCode}</dd>
            <dt className="text-ink-muted">Currency</dt>
            <dd className="font-medium text-ink">{data.currency}</dd>
            <dt className="text-ink-muted">Time zone</dt>
            <dd className="font-medium text-ink">{data.defaultTimezone}</dd>
            <dt className="text-ink-muted">Locale</dt>
            <dd className="font-medium text-ink">{data.defaultLocale}</dd>
            <dt className="text-ink-muted">Created</dt>
            <dd className="font-medium text-ink">
              {new Date(data.createdAt).toLocaleString('en-IN')}
            </dd>
          </dl>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader
              title={suspended ? 'Reactivate tenant' : 'Suspend tenant'}
              description={
                suspended
                  ? 'Members regain access immediately.'
                  : 'Members lose access immediately. Issued customer rewards stay valid records.'
              }
            />
            <div className="flex flex-col gap-4 p-5">
              {error === null ? null : (
                <Alert tone="danger" title="Not changed">
                  {error}
                </Alert>
              )}
              <TextField
                label="Reason (recorded in the audit log)"
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              <div>
                <Button
                  variant={suspended ? 'primary' : 'danger'}
                  loading={busy}
                  disabled={reason.trim().length < 3}
                  onClick={() => void changeStatus(suspended ? 'active' : 'suspended')}
                >
                  {suspended ? 'Reactivate' : 'Suspend'}
                </Button>
              </div>
            </div>
          </Card>
        ) : null}
      </div>
    </>
  );
}
