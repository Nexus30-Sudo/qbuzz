'use client';

import { platformRoleHasPermission } from '@qbuzz/contracts';
import { AppShell, Badge, Button, Spinner, type NavItem } from '@qbuzz/ui';
import { useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super admin',
  platform_admin: 'Platform admin',
  support_agent: 'Support',
  finance_ops: 'Finance ops',
  security_officer: 'Security',
};

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  const { state, signOut } = useSession();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (state.status === 'signed-out') router.replace('/sign-in');
  }, [state.status, router]);

  if (state.status !== 'signed-in') {
    return (
      <div className="grid min-h-dvh place-items-center text-brand">
        <Spinner size="lg" label="Loading" />
      </div>
    );
  }

  const role = state.session.platformRole;
  const nav: NavItem[] = [
    { href: '/tenants', label: 'Tenants', current: pathname.startsWith('/tenants') },
  ];
  if (role !== null && platformRoleHasPermission(role, 'platform.audit.read')) {
    nav.push({ href: '/audit', label: 'Audit log', current: pathname.startsWith('/audit') });
  }

  return (
    <AppShell
      productLabel="Admin"
      linkComponent={Link}
      nav={nav}
      topBar={
        <>
          <span className="hidden text-sm text-ink-muted sm:inline">
            {state.session.user.email}
          </span>
          {state.session.platformRole === null ? null : (
            <Badge tone="brand">{ROLE_LABELS[state.session.platformRole]}</Badge>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut().then(() => router.replace('/sign-in'))}
          >
            Sign out
          </Button>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
