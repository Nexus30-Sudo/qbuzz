'use client';

import { SessionProvider } from '@qbuzz/ui/session';
import type { ReactNode } from 'react';
import { api } from '../lib/api';
import { CounterProvider } from '../lib/counter';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider api={api} client="staff">
      <CounterProvider>{children}</CounterProvider>
    </SessionProvider>
  );
}
