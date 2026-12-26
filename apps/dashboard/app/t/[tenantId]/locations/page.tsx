'use client';

import { roleHasPermission, type Location } from '@qbuzz/contracts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Skeleton,
  TextField,
} from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

function NewLocationForm({ tenantId, onCreated }: { tenantId: string; onCreated: () => void }) {
  const { api } = useSession();
  const [form, setForm] = useState({ code: '', name: '', city: '', timezone: 'Asia/Kolkata' });
  // One key per attempt: a double-click or network retry cannot create two locations.
  const [idempotencyKey, setIdempotencyKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post(
        `/v1/tenants/${tenantId}/locations`,
        {
          code: form.code,
          name: form.name,
          timezone: form.timezone,
          address: { city: form.city || null },
        },
        { idempotencyKey },
      );
      setForm({ code: '', name: '', city: '', timezone: form.timezone });
      setIdempotencyKey(api.newIdempotencyKey());
      onCreated();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="grid gap-4 p-5 sm:grid-cols-2"
      noValidate
    >
      {error !== null && error.status !== 422 ? (
        <Alert tone="danger" title="Could not add the location" className="sm:col-span-2">
          {error.message}
        </Alert>
      ) : null}
      <TextField
        label="Location code"
        hint="Short and unique, e.g. CBE-01"
        required
        value={form.code}
        error={error?.fieldError('body.code')}
        onChange={(event) => setForm({ ...form, code: event.target.value })}
      />
      <TextField
        label="Name"
        required
        value={form.name}
        error={error?.fieldError('body.name')}
        onChange={(event) => setForm({ ...form, name: event.target.value })}
      />
      <TextField
        label="City"
        value={form.city}
        onChange={(event) => setForm({ ...form, city: event.target.value })}
      />
      <TextField
        label="Time zone"
        hint="IANA name; campaign schedules use it"
        required
        value={form.timezone}
        error={error?.fieldError('body.timezone')}
        onChange={(event) => setForm({ ...form, timezone: event.target.value })}
      />
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy}>
          Add location
        </Button>
      </div>
    </form>
  );
}

export default function LocationsPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canManage =
    membership !== undefined && roleHasPermission(membership.role, 'location.manage');
  const [showForm, setShowForm] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );

  async function setStatus(location: Location, status: Location['status']) {
    setActionError(null);
    try {
      await api.patch(
        `/v1/tenants/${tenantId}/locations/${location.id}`,
        { status },
        { ifMatch: location.version },
      );
      locations.reload();
    } catch (caught) {
      setActionError(
        caught instanceof ApiError && caught.status === 412
          ? 'Someone else changed this location. The list has been refreshed — try again.'
          : 'Could not update the location.',
      );
      locations.reload();
    }
  }

  return (
    <>
      <PageHeader
        title="Locations"
        description="Branches, outlets and event venues. Staff access and QR codes are scoped to locations."
        actions={
          canManage ? (
            <Button onClick={() => setShowForm((value) => !value)}>
              {showForm ? 'Close' : 'Add location'}
            </Button>
          ) : undefined
        }
      />
      {showForm ? (
        <Card className="mb-6">
          <CardHeader title="New location" />
          <NewLocationForm
            tenantId={tenantId}
            onCreated={() => {
              setShowForm(false);
              locations.reload();
            }}
          />
        </Card>
      ) : null}
      {actionError === null ? null : (
        <Alert tone="warning" title="Not saved" className="mb-4">
          {actionError}
        </Alert>
      )}
      {locations.loading && locations.data === undefined ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : locations.error !== undefined ? (
        <Alert tone="danger" title="Could not load locations">
          {locations.error.message}
        </Alert>
      ) : (locations.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="No locations yet"
          description="Add your first branch to start placing QR codes and inviting staff."
          action={
            canManage ? <Button onClick={() => setShowForm(true)}>Add location</Button> : undefined
          }
        />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {locations.data?.items.map((location) => (
              <li key={location.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="rounded-md bg-surface-sunken px-2 py-1 font-mono text-xs font-semibold text-ink-muted">
                  {location.code}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{location.name}</p>
                  <p className="text-sm text-ink-muted">
                    {[location.address.city, location.timezone].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Badge tone={location.status === 'active' ? 'success' : 'neutral'}>
                  {location.status === 'active' ? 'Active' : 'Archived'}
                </Badge>
                {canManage ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void setStatus(location, location.status === 'active' ? 'archived' : 'active')
                    }
                  >
                    {location.status === 'active' ? 'Archive' : 'Restore'}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
