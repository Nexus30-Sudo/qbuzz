'use client';

import { FocusLayout } from '@qbuzz/ui';
import { SignInForm } from '@qbuzz/ui/sign-in';
import { useRouter } from 'next/navigation';

export default function SignInPage() {
  const router = useRouter();
  return (
    <FocusLayout footer="For cashiers and branch managers.">
      <SignInForm
        title="QBUZZ Staff"
        subtitle="Validate and redeem customer rewards at your branch."
        onSignedIn={() => router.replace('/')}
      />
    </FocusLayout>
  );
}
