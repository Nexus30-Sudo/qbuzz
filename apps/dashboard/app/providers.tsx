'use client';

import { SessionProvider } from '@qbuzz/ui/session';
import type { ReactNode } from 'react';
import { api } from '../lib/api';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider api={api} client="dashboard">
      {children}
    </SessionProvider>
  );
}
