'use client';

import { FocusLayout } from '@qbuzz/ui';
import { SignInForm } from '@qbuzz/ui/sign-in';
import { useRouter } from 'next/navigation';

export default function SignInPage() {
  const router = useRouter();
  return (
    <FocusLayout footer="Restricted to QBUZZ platform staff. All actions are audited.">
      <SignInForm
        title="QBUZZ platform console"
        subtitle="Manage tenants, plans and platform operations."
        onSignedIn={() => router.replace('/tenants')}
      />
    </FocusLayout>
  );
}
