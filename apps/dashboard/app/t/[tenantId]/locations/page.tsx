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
import { linkHost } from '../../../../lib/feedback';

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

/** What customers see after playing, in the default style: the same for every customer. */
function ReviewPreview() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-2.5 rounded-xl p-3 text-[#fff3d6]"
      style={{ background: 'radial-gradient(120% 120% at 50% 0%, #8f0e16 0%, #4a0509 100%)' }}
    >
      <span className="inline-flex size-8 flex-none items-center justify-center rounded-[10px] bg-[rgba(255,241,201,0.14)] text-[#ffd36b]">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12a8 8 0 0 1-11.5 7.2L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
        </svg>
      </span>
      <span className="min-w-0 flex-1 text-[13px] font-extrabold">
        Want to write a public review?
      </span>
      <span className="flex-none rounded-full border-[1.5px] border-[rgba(255,233,168,0.7)] px-2.5 py-1.5 text-xs font-extrabold">
        Write a review
      </span>
    </div>
  );
}

function EditLocationForm({
  tenantId,
  location,
  onSaved,
  onCancel,
}: {
  tenantId: string;
  location: Location;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { api } = useSession();
  const [form, setForm] = useState({
    name: location.name,
    city: location.address.city ?? '',
    timezone: location.timezone,
    reviewUrl: location.reviewUrl ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Fields changed since the last try: their old error no longer applies. */
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const fieldError = (path: string) => (changed.has(path) ? undefined : error?.fieldError(path));
  const change = (patch: Partial<typeof form>, path: string) => {
    setForm({ ...form, ...patch });
    setChanged((fields) => new Set(fields).add(path));
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setChanged(new Set());
    const link = form.reviewUrl.trim();
    try {
      await api.patch(
        `/v1/tenants/${tenantId}/locations/${location.id}`,
        {
          name: form.name,
          timezone: form.timezone,
          address: { city: form.city.trim() === '' ? null : form.city },
          reviewUrl: link === '' ? null : link,
        },
        { ifMatch: location.version },
      );
      onSaved();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      aria-labelledby={`edit-${location.id}`}
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex items-center gap-2">
        <h2 id={`edit-${location.id}`} className="text-[17px] font-extrabold text-ink">
          Edit {location.name}
        </h2>
        <span className="rounded-md bg-surface-sunken px-2 py-0.5 font-mono text-xs font-semibold text-ink-muted">
          {location.code}
        </span>
      </div>
      {error !== null && error.status !== 422 ? (
        <Alert tone="danger" title="Not saved">
          {error.status === 412
            ? 'Someone else changed this location. Cancel, then try again with the latest details.'
            : error.message}
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Name"
          required
          value={form.name}
          error={fieldError('body.name')}
          onChange={(event) => change({ name: event.target.value }, 'body.name')}
        />
        <TextField
          label="City"
          value={form.city}
          error={fieldError('body.address.city')}
          onChange={(event) => change({ city: event.target.value }, 'body.address.city')}
        />
        <TextField
          label="Time zone"
          hint="IANA name; campaign schedules use it"
          required
          value={form.timezone}
          error={fieldError('body.timezone')}
          onChange={(event) => change({ timezone: event.target.value }, 'body.timezone')}
        />
      </div>
      <div className="border-t border-line pt-4">
        <TextField
          label="Public review link (optional)"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://"
          hint="The address of this branch’s Google, Facebook or other review page. It must start with https://."
          value={form.reviewUrl}
          error={fieldError('body.reviewUrl')}
          onChange={(event) => change({ reviewUrl: event.target.value }, 'body.reviewUrl')}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-bold text-ink-muted">
          Every customer sees this after playing, whatever they rate or win:
        </p>
        <ReviewPreview />
      </div>
      <div className="flex gap-2.5">
        <Button type="submit" loading={busy}>
          Save changes
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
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
  /** The location being edited, if any (one at a time). */
  const [editing, setEditing] = useState<string | null>(null);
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
            {locations.data?.items.map((location) =>
              editing === location.id ? (
                <li key={location.id} className="px-5 py-5">
                  <EditLocationForm
                    tenantId={tenantId}
                    location={location}
                    onSaved={() => {
                      setEditing(null);
                      locations.reload();
                    }}
                    onCancel={() => {
                      setEditing(null);
                      locations.reload();
                    }}
                  />
                </li>
              ) : (
                <li key={location.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <span className="rounded-md bg-surface-sunken px-2 py-1 font-mono text-xs font-semibold text-ink-muted">
                    {location.code}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{location.name}</p>
                    <p className="text-sm text-ink-muted">
                      {[location.address.city, location.timezone].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-xs font-semibold text-ink-muted">
                      Review link:{' '}
                      {location.reviewUrl === null ? 'not set' : linkHost(location.reviewUrl)}
                    </p>
                  </div>
                  <Badge tone={location.status === 'active' ? 'success' : 'neutral'}>
                    {location.status === 'active' ? 'Active' : 'Archived'}
                  </Badge>
                  {canManage ? (
                    <Button variant="secondary" size="sm" onClick={() => setEditing(location.id)}>
                      Edit<span className="sr-only"> {location.name}</span>
                    </Button>
                  ) : null}
                  {canManage ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void setStatus(
                          location,
                          location.status === 'active' ? 'archived' : 'active',
                        )
                      }
                    >
                      {location.status === 'active' ? 'Archive' : 'Restore'}
                    </Button>
                  ) : null}
                </li>
              ),
            )}
          </ul>
        </Card>
      )}
    </>
  );
}
