'use client';

import {
  platformRoleHasPermission,
  type CreateTenantResponse,
  type Tenant,
} from '@qbuzz/contracts';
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
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? 'http://localhost:3001';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function CreateTenant({ onCreated }: { onCreated: (result: CreateTenantResponse) => void }) {
  const { api } = useSession();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [key, setKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<CreateTenantResponse>(
        '/v1/admin/tenants',
        { name, slug, ownerEmail },
        { idempotencyKey: key },
      );
      setName('');
      setSlug('');
      setSlugEdited(false);
      setOwnerEmail('');
      setKey(api.newIdempotencyKey());
      onCreated(result);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="grid gap-4 p-5 sm:grid-cols-3"
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      {error !== null && error.status !== 422 ? (
        <Alert tone="danger" title="Could not create the tenant" className="sm:col-span-3">
          {error.message}
        </Alert>
      ) : null}
      <TextField
        label="Business name"
        required
        value={name}
        error={error?.fieldError('body.name')}
        onChange={(event) => {
          setName(event.target.value);
          if (!slugEdited) setSlug(slugify(event.target.value));
        }}
      />
      <TextField
        label="Slug"
        hint="Used in links; lower-case and hyphens"
        required
        value={slug}
        error={error?.fieldError('body.slug')}
        onChange={(event) => {
          setSlugEdited(true);
          setSlug(event.target.value);
        }}
      />
      <TextField
        label="Owner e-mail"
        type="email"
        required
        value={ownerEmail}
        error={error?.fieldError('body.ownerEmail')}
        onChange={(event) => setOwnerEmail(event.target.value)}
      />
      <p className="text-sm text-ink-muted sm:col-span-2">
        Defaults: India, INR, Asia/Kolkata, English (India). The owner sets their own password.
      </p>
      <div className="sm:text-right">
        <Button type="submit" loading={busy}>
          Create tenant
        </Button>
      </div>
    </form>
  );
}

export default function TenantsPage() {
  const { api, state } = useSession();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [created, setCreated] = useState<CreateTenantResponse | null>(null);
  const tenants = useResource(`tenants:${search}`, () =>
    api.get<Page<Tenant>>(
      `/v1/admin/tenants?limit=100${search === '' ? '' : `&q=${encodeURIComponent(search)}`}`,
    ),
  );
  const role = state.status === 'signed-in' ? state.session.platformRole : null;
  const canCreate = role !== null && platformRoleHasPermission(role, 'platform.tenant.manage');

  return (
    <>
      <PageHeader
        title="Tenants"
        description="Businesses using QBUZZ."
        actions={
          canCreate ? (
            <Button onClick={() => setShowCreate((value) => !value)}>
              {showCreate ? 'Close' : 'New tenant'}
            </Button>
          ) : undefined
        }
      />
      {created === null ? null : (
        <Alert tone="success" title={`${created.tenant.name} created`} className="mb-6">
          <p>
            Send this one-time owner invitation link to {created.ownerInvitation.invitation.email}:
          </p>
          <code className="mt-2 block overflow-x-auto rounded-md bg-surface px-2 py-1 text-xs text-ink">
            {`${DASHBOARD_URL}/invite/${created.ownerInvitation.acceptToken}`}
          </code>
        </Alert>
      )}
      {showCreate ? (
        <Card className="mb-6">
          <CardHeader
            title="New tenant"
            description="Creates the business and invites its first owner in one step."
          />
          <CreateTenant
            onCreated={(result) => {
              setCreated(result);
              setShowCreate(false);
              tenants.reload();
            }}
          />
        </Card>
      ) : null}
      <form
        className="mb-4 flex gap-2"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(query.trim());
        }}
      >
        <label className="sr-only" htmlFor="tenant-search">
          Search tenants
        </label>
        <input
          id="tenant-search"
          className="h-10 w-full max-w-sm rounded-md border border-line-strong bg-surface px-3 text-sm"
          placeholder="Search by name or slug"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      {tenants.loading && tenants.data === undefined ? (
        <Skeleton className="h-40" />
      ) : tenants.error !== undefined ? (
        <Alert tone="danger" title="Could not load tenants">
          {tenants.error.message}
        </Alert>
      ) : (tenants.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          title="No tenants found"
          description={
            search === '' ? 'Create the first business to get started.' : 'Try a different search.'
          }
        />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {tenants.data?.items.map((tenant) => (
              <li key={tenant.id}>
                <Link
                  href={`/tenants/${tenant.id}`}
                  className="flex flex-wrap items-center gap-4 px-5 py-4 hover:bg-surface-sunken"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{tenant.name}</p>
                    <p className="text-sm text-ink-muted">
                      {tenant.slug} · {tenant.currency} · {tenant.defaultTimezone}
                    </p>
                  </div>
                  <Badge tone={tenant.status === 'active' ? 'success' : 'warning'}>
                    {tenant.status}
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
