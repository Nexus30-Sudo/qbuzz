'use client';

import {
  roleHasPermission,
  TENANT_ROLES,
  type Invitation,
  type InvitationCreated,
  type Location,
  type Member,
  type TenantRole,
} from '@qbuzz/contracts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  SelectField,
  Skeleton,
  TextField,
} from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { formatDate, INVITATION_TONES, ROLE_HINTS, ROLE_LABELS } from '../../../../lib/labels';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const BRANCH_ROLES: readonly TenantRole[] = ['branch_manager', 'cashier'];
const roleOptions = TENANT_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] }));

function InviteForm({
  tenantId,
  locations,
  onInvited,
}: {
  tenantId: string;
  locations: Location[];
  onInvited: (created: InvitationCreated) => void;
}) {
  const { api } = useSession();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TenantRole>('marketer');
  const [selected, setSelected] = useState<string[]>([]);
  const [key, setKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const branchScoped = BRANCH_ROLES.includes(role);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await api.post<InvitationCreated>(
        `/v1/tenants/${tenantId}/invitations`,
        { email, role, allLocations: !branchScoped, locationIds: branchScoped ? selected : [] },
        { idempotencyKey: key },
      );
      setEmail('');
      setSelected([]);
      setKey(api.newIdempotencyKey());
      onInvited(created);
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
        <Alert tone="danger" title="Could not send the invitation" className="sm:col-span-2">
          {error.message}
        </Alert>
      ) : null}
      <TextField
        label="E-mail"
        type="email"
        required
        value={email}
        error={error?.fieldError('body.email')}
        onChange={(event) => setEmail(event.target.value)}
      />
      <SelectField
        label="Role"
        options={roleOptions}
        value={role}
        hint={ROLE_HINTS[role]}
        onChange={(event) => setRole(event.target.value as TenantRole)}
      />
      {branchScoped ? (
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-medium text-ink">Locations</legend>
          {error?.fieldError('body.locationIds') === undefined ? null : (
            <p className="mt-1 text-sm text-danger">{error.fieldError('body.locationIds')}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {locations.map((location) => (
              <label
                key={location.id}
                className="flex cursor-pointer items-center gap-2 rounded-md border border-line-strong px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-soft"
              >
                <input
                  type="checkbox"
                  className="accent-[var(--qb-brand)]"
                  checked={selected.includes(location.id)}
                  onChange={(event) =>
                    setSelected(
                      event.target.checked
                        ? [...selected, location.id]
                        : selected.filter((id) => id !== location.id),
                    )
                  }
                />
                {location.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy}>
          Create invitation
        </Button>
      </div>
    </form>
  );
}

function InviteLink({ created, onDismiss }: { created: InvitationCreated; onDismiss: () => void }) {
  const link = `${window.location.origin}/invite/${created.acceptToken}`;
  const [copied, setCopied] = useState(false);
  return (
    <Alert
      tone="success"
      title={`Invitation created for ${created.invitation.email}`}
      className="mb-6"
    >
      <p>
        Share this link with them. It is shown only once and expires on{' '}
        {formatDate(created.invitation.expiresAt)}. (E-mail delivery starts once an e-mail provider
        is approved.)
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="max-w-full overflow-x-auto rounded-md bg-surface px-2 py-1 text-xs text-ink">
          {link}
        </code>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}
        >
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Done
        </Button>
      </div>
    </Alert>
  );
}

export default function TeamPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canRead = membership !== undefined && roleHasPermission(membership.role, 'member.read');
  const canManage = membership !== undefined && roleHasPermission(membership.role, 'member.manage');
  const [showInvite, setShowInvite] = useState(false);
  const [created, setCreated] = useState<InvitationCreated | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const members = useResource(canRead ? `members:${tenantId}` : null, () =>
    api.get<Page<Member>>(`/v1/tenants/${tenantId}/members?limit=100`),
  );
  const invitations = useResource(canRead ? `invitations:${tenantId}` : null, () =>
    api.get<Page<Invitation>>(`/v1/tenants/${tenantId}/invitations?status=pending&limit=100`),
  );
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?status=active&limit=100`),
  );

  async function changeRole(member: Member, role: TenantRole) {
    setNotice(null);
    try {
      await api.patch(`/v1/tenants/${tenantId}/members/${member.membershipId}`, { role });
      members.reload();
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : 'Could not change the role.');
    }
  }

  async function revoke(invitation: Invitation) {
    await api
      .post(`/v1/tenants/${tenantId}/invitations/${invitation.id}/revoke`)
      .catch(() => undefined);
    invitations.reload();
  }

  if (!canRead) {
    return (
      <EmptyState
        title="Team is managed by owners"
        description="Ask an owner of this business to change team members."
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Team"
        description="Who can sign in to this business, with which role and at which locations."
        actions={
          canManage ? (
            <Button onClick={() => setShowInvite((value) => !value)}>
              {showInvite ? 'Close' : 'Invite member'}
            </Button>
          ) : undefined
        }
      />
      {created === null ? null : (
        <InviteLink created={created} onDismiss={() => setCreated(null)} />
      )}
      {notice === null ? null : (
        <Alert tone="warning" title="Not changed" className="mb-4">
          {notice}
        </Alert>
      )}
      {showInvite ? (
        <Card className="mb-6">
          <CardHeader
            title="Invite a team member"
            description="They choose their own password when they accept."
          />
          <InviteForm
            tenantId={tenantId}
            locations={locations.data?.items ?? []}
            onInvited={(result) => {
              setCreated(result);
              setShowInvite(false);
              invitations.reload();
            }}
          />
        </Card>
      ) : null}

      <Card className="mb-6">
        <CardHeader title="Members" />
        {members.loading && members.data === undefined ? (
          <div className="p-5">
            <Skeleton className="h-12" />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {members.data?.items.map((member) => (
              <li key={member.membershipId} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div
                  className="grid size-9 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-ink"
                  aria-hidden="true"
                >
                  {member.displayName.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{member.displayName}</p>
                  <p className="truncate text-sm text-ink-muted">{member.email}</p>
                </div>
                <span className="text-sm text-ink-muted">
                  {member.allLocations
                    ? 'All locations'
                    : `${member.locationIds.length} location(s)`}
                </span>
                {member.status === 'suspended' ? <Badge tone="warning">Suspended</Badge> : null}
                {canManage ? (
                  <select
                    aria-label={`Role for ${member.displayName}`}
                    className="h-9 rounded-md border border-line-strong bg-surface px-2 text-sm"
                    value={member.role}
                    onChange={(event) => void changeRole(member, event.target.value as TenantRole)}
                  >
                    {roleOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Badge tone="brand">{ROLE_LABELS[member.role]}</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Pending invitations" />
        {(invitations.data?.items.length ?? 0) === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-muted">No pending invitations.</p>
        ) : (
          <ul className="divide-y divide-line">
            {invitations.data?.items.map((invitation) => (
              <li key={invitation.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{invitation.email}</p>
                  <p className="text-sm text-ink-muted">
                    {ROLE_LABELS[invitation.role]} · expires {formatDate(invitation.expiresAt)}
                  </p>
                </div>
                <Badge tone={INVITATION_TONES[invitation.status]}>{invitation.status}</Badge>
                {canManage ? (
                  <Button size="sm" variant="secondary" onClick={() => void revoke(invitation)}>
                    Revoke
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
