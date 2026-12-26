'use client';

import { FocusLayout } from '@qbuzz/ui';
import { SignInForm } from '@qbuzz/ui/sign-in';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

/** Only same-site paths are accepted as a post-sign-in destination (no open redirects). */
function safeNext(value: string | null): string {
  return value !== null && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

function SignIn() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  return (
    <SignInForm
      title="Sign in to QBUZZ Business"
      subtitle="Run campaigns, rewards and feedback for your business."
      onSignedIn={() => router.replace(next)}
    />
  );
}

export default function SignInPage() {
  return (
    <FocusLayout footer="Invited by your team? Open the invitation link you received.">
      <Suspense>
        <SignIn />
      </Suspense>
    </FocusLayout>
  );
}
