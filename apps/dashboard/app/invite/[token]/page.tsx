'use client';

import type { AcceptInvitationResponse, InvitationPreview } from '@qbuzz/contracts';
import { Alert, Button, Card, FocusLayout, Spinner, TextField } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { formatDate, ROLE_LABELS } from '../../../lib/labels';

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { state, api, refresh } = useSession();
  const preview = useResource(`invite:${token}`, () =>
    api.get<InvitationPreview>(`/v1/invitations/${token}`),
  );
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [staffOnly, setStaffOnly] = useState(false);

  async function accept(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = preview.data?.accountExists === true ? {} : { displayName, password };
      const result = await api.post<AcceptInvitationResponse>(
        `/v1/invitations/${token}/accept`,
        body,
      );
      if (result.signedIn) {
        await refresh();
        router.replace(`/t/${result.tenantId}`);
      } else {
        setStaffOnly(true);
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (preview.loading) {
    content = (
      <div className="grid place-items-center py-10 text-brand">
        <Spinner size="lg" label="Checking invitation" />
      </div>
    );
  } else if (preview.error !== undefined || preview.data === undefined) {
    const gone = preview.error instanceof ApiError && preview.error.status === 410;
    content = (
      <Alert
        tone="warning"
        title={gone ? 'This invitation is no longer valid' : 'Invitation not found'}
      >
        Ask the business owner to send you a new invitation.
      </Alert>
    );
  } else if (staffOnly) {
    content = (
      <Alert tone="success" title="Your account is ready">
        Sign in to the QBUZZ Staff app with your e-mail and new password.
      </Alert>
    );
  } else if (preview.data.accountExists) {
    const signedIn = state.status === 'signed-in';
    content = (
      <>
        <p className="text-sm text-ink-muted">
          You already have a QBUZZ account ({preview.data.emailHint}).{' '}
          {signedIn ? 'Accept to add this business to it.' : 'Sign in with that account first.'}
        </p>
        {error === null ? null : (
          <Alert tone="danger" title="Could not accept" className="mt-4">
            {error.message}
          </Alert>
        )}
        <div className="mt-6">
          {signedIn ? (
            <Button size="lg" fullWidth loading={busy} onClick={() => void accept()}>
              Accept invitation
            </Button>
          ) : (
            <Link
              href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`}
              className="inline-flex h-12 w-full items-center justify-center rounded-md bg-brand font-semibold text-on-brand hover:bg-brand-hover"
            >
              Sign in to accept
            </Link>
          )}
        </div>
      </>
    );
  } else {
    content = (
      <form className="flex flex-col gap-4" onSubmit={(event) => void accept(event)} noValidate>
        <p className="text-sm text-ink-muted">Create your account for {preview.data.emailHint}.</p>
        {error !== null && error.status !== 422 ? (
          <Alert tone="danger" title="Could not accept">
            {error.message}
          </Alert>
        ) : null}
        <TextField
          label="Your name"
          autoComplete="name"
          required
          value={displayName}
          error={error?.fieldError('body.displayName')}
          onChange={(event) => setDisplayName(event.target.value)}
        />
        <TextField
          label="Choose a password"
          type="password"
          autoComplete="new-password"
          hint="At least 12 characters. A short sentence works well."
          required
          value={password}
          error={error?.fieldError('body.password')}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button type="submit" size="lg" fullWidth loading={busy}>
          Accept and continue
        </Button>
      </form>
    );
  }

  return (
    <FocusLayout>
      <Card className="p-6 shadow-lg sm:p-8">
        <h1 className="text-xl font-bold text-ink">
          {preview.data === undefined ? 'Invitation' : `Join ${preview.data.tenantName}`}
        </h1>
        {preview.data === undefined ? null : (
          <p className="mb-5 mt-1 text-sm text-ink-muted">
            As {ROLE_LABELS[preview.data.role]} · invitation expires{' '}
            {formatDate(preview.data.expiresAt)}
          </p>
        )}
        {content}
      </Card>
    </FocusLayout>
  );
}
