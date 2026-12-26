'use client';

import { Spinner } from '@qbuzz/ui';
import { useSession } from '@qbuzz/ui/session';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function HomePage() {
  const { state } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (state.status === 'signed-in') router.replace('/tenants');
    if (state.status === 'signed-out') router.replace('/sign-in');
  }, [state.status, router]);
  return (
    <div className="grid min-h-dvh place-items-center text-brand">
      <Spinner size="lg" label="Loading" />
    </div>
  );
}
