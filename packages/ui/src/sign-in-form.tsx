'use client';

import type { SessionResponse } from '@qbuzz/contracts';
import { useState, type FormEvent } from 'react';
import { ApiError } from './api/client';
import { Button } from './components/button';
import { Alert } from './components/feedback';
import { TextField } from './components/form';
import { Card } from './components/layout';
import { useSession } from './session';

function messageFor(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'The e-mail or password is incorrect.';
    if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
    if (error.status === 422) return 'Check the e-mail and password and try again.';
    return error.message;
  }
  return 'We could not reach QBUZZ. Check your connection and try again.';
}

export function SignInForm({
  title,
  subtitle,
  onSignedIn,
}: {
  title: string;
  subtitle: string;
  onSignedIn: (session: SessionResponse) => void;
}) {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSignedIn(await signIn(email, password));
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 shadow-lg sm:p-8">
      <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
      <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
      <form
        className="mt-6 flex flex-col gap-4"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        {error === null ? null : (
          <Alert tone="danger" title="Sign-in failed">
            {error}
          </Alert>
        )}
        <TextField
          label="E-mail"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <Button type="submit" size="lg" fullWidth loading={busy}>
          Sign in
        </Button>
      </form>
    </Card>
  );
}
