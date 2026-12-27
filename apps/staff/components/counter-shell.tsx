'use client';

import type { Location, MembershipSummary } from '@qbuzz/contracts';
import { Alert, Button, Logo, Spinner } from '@qbuzz/ui';
import { useResource, useSession } from '@qbuzz/ui/session';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { useCounter } from '../lib/counter';
import { firstName, initials } from '../lib/format';
import { isAppleMobile, useInstall } from '../lib/install';
import { InstallSheet } from './install-sheet';

export interface ReadyCounter {
  membership: MembershipSummary;
  branch: Location;
  branches: Location[];
  canApprove: boolean;
  userName: string;
  /** Re-count the waiting undo requests shown on the tab. */
  refreshPending: () => void;
}

function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const REDEEM_ICON =
  'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10';
const HISTORY_ICON = 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2';
const UNDO_ICON = 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11';
const PIN_ICON =
  'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';

function Header({ userName, menu }: { userName: string; menu: ReactNode }) {
  return (
    <header className="flex h-14 flex-none items-center justify-between border-b border-line bg-surface px-4">
      <span className="flex items-center gap-2.5">
        <Logo />
        <span className="text-sm font-bold text-ink-muted">Counter</span>
      </span>
      {userName === '' ? null : menu}
    </header>
  );
}

function AccountMenu({ userName, canChange }: { userName: string; canChange: boolean }) {
  const { signOut } = useSession();
  const { changeBranch } = useCounter();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [appleMobile, setAppleMobile] = useState(false);
  const { installed } = useInstall();
  const menuId = useId();
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-1 pr-1 pl-3 text-sm font-semibold text-ink-muted hover:bg-surface-sunken"
      >
        {firstName(userName)}
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-violet-100 text-xs font-extrabold text-brand-ink"
        >
          {initials(userName)}
        </span>
        <span className="sr-only">Account menu</span>
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute top-12 right-0 z-20 flex w-56 flex-col rounded-xl border border-line bg-surface p-1.5 shadow-lg"
        >
          {canChange ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                changeBranch();
              }}
              className="min-h-11 cursor-pointer rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-surface-sunken"
            >
              Change branch
            </button>
          ) : null}
          {installed ? null : (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAppleMobile(isAppleMobile());
                setInstallOpen(true);
              }}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-surface-sunken"
            >
              <Icon
                d="M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 7v7m0 0 3-3m-3 3-3-3"
                size={18}
              />
              Install on this phone
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut().then(() => router.replace('/sign-in'))}
            className="min-h-11 cursor-pointer rounded-lg px-3 text-left text-sm font-semibold text-ink hover:bg-surface-sunken"
          >
            Sign out
          </button>
        </div>
      ) : null}
      <InstallSheet
        open={installOpen}
        appleMobile={appleMobile}
        onClose={() => setInstallOpen(false)}
      />
    </div>
  );
}

function Gate({ title, children }: { title: string; children: ReactNode }) {
  const { userName, canChange } = useCounter();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <Header
        userName={userName}
        menu={<AccountMenu userName={userName} canChange={canChange} />}
      />
      <main id="main" className="mx-auto w-full max-w-md flex-1 px-5 py-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
        <div className="mt-5 flex flex-col gap-3">{children}</div>
      </main>
    </div>
  );
}

function Choice({
  title,
  detail,
  onClick,
}: {
  title: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 cursor-pointer flex-col items-start justify-center rounded-2xl border border-line bg-surface px-4 py-3 text-left hover:border-brand"
    >
      <span className="text-base font-bold text-ink">{title}</span>
      {detail === undefined ? null : (
        <span className="text-sm font-medium text-ink-muted">{detail}</span>
      )}
    </button>
  );
}

function NavLink({
  href,
  label,
  icon,
  current,
  badge,
}: {
  href: string;
  label: string;
  icon: string;
  current: boolean;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`relative flex min-h-12 min-w-[88px] flex-col items-center justify-center gap-0.5 text-xs ${current ? 'font-extrabold text-brand-ink' : 'font-bold text-ink-muted'}`}
    >
      <Icon d={icon} />
      {label}
      {badge === undefined ? null : (
        <span className="absolute top-0 right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-extrabold text-white">
          {badge}
          <span className="sr-only"> waiting</span>
        </span>
      )}
    </Link>
  );
}

/**
 * Every counter screen: header, the branch, the screen itself and the bottom tabs. Until a
 * business and branch are known it asks for them (or waits for sign-in).
 */
export function CounterShell({ children }: { children: (counter: ReadyCounter) => ReactNode }) {
  const { state, userName, chooseBusiness, chooseBranch, canChange } = useCounter();
  const { api } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const ready = state.status === 'ready' ? state : null;
  const pending = useResource(
    ready !== null && ready.canApprove
      ? `undo-pending:${ready.membership.tenantId}:${ready.branch.id}:${pathname}`
      : null,
    () =>
      api.get<{ items: unknown[]; nextCursor: string | null }>(
        `/v1/tenants/${ready?.membership.tenantId ?? ''}/void-requests?status=pending&locationId=${ready?.branch.id ?? ''}&limit=99`,
      ),
  );

  useEffect(() => {
    if (state.status === 'signed-out') router.replace('/sign-in');
  }, [state.status, router]);

  if (state.status === 'loading' || state.status === 'signed-out') {
    return (
      <div className="grid min-h-dvh place-items-center text-brand">
        <Spinner size="lg" label="Loading" />
      </div>
    );
  }
  if (state.status === 'no-access') {
    return (
      <Gate title="The counter isn’t set up for you">
        <Alert tone="info" title="Ask the business owner">
          Your account can’t redeem vouchers yet. The owner can give you a cashier or branch manager
          role in the QBUZZ dashboard.
        </Alert>
      </Gate>
    );
  }
  if (state.status === 'error') {
    return (
      <Gate title="Something went wrong">
        <Alert tone="danger" title="Couldn’t load your branches">
          {state.message}
        </Alert>
        <Button variant="secondary" onClick={state.retry}>
          Try again
        </Button>
      </Gate>
    );
  }
  if (state.status === 'choose-business') {
    return (
      <Gate title="Which business?">
        {state.memberships.map((membership) => (
          <Choice
            key={membership.tenantId}
            title={membership.tenantName}
            onClick={() => chooseBusiness(membership.tenantId)}
          />
        ))}
      </Gate>
    );
  }
  if (state.status === 'choose-branch') {
    return (
      <Gate title="Where are you working today?">
        {state.branches.length === 0 ? (
          <Alert tone="info" title="No branches yet">
            {state.membership.tenantName} has no branch you can work at. Ask the owner to add you to
            one.
          </Alert>
        ) : (
          state.branches.map((branch) => (
            <Choice
              key={branch.id}
              title={branch.name}
              detail={[branch.code, branch.address.city].filter(Boolean).join(' · ')}
              onClick={() => chooseBranch(branch.id)}
            />
          ))
        )}
      </Gate>
    );
  }

  const count = pending.data?.items.length ?? 0;
  const badge = count === 0 ? undefined : pending.data?.nextCursor !== null ? '99+' : String(count);
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <Header
        userName={userName}
        menu={<AccountMenu userName={userName} canChange={canChange} />}
      />
      <p className="mx-auto mt-3.5 flex w-full max-w-md items-center gap-1.5 px-5 text-[13px] font-semibold text-ink-muted">
        <Icon d={PIN_ICON} size={16} />
        {state.membership.tenantName} · {state.branch.name}
      </p>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-1.5 pb-4">
        {children({ ...state, userName, refreshPending: pending.reload })}
      </main>
      <nav
        aria-label="Counter"
        className="sticky bottom-0 flex h-16 flex-none items-center justify-around border-t border-line bg-surface px-3"
      >
        <NavLink href="/" label="Redeem" icon={REDEEM_ICON} current={pathname === '/'} />
        <NavLink
          href="/history"
          label="History"
          icon={HISTORY_ICON}
          current={pathname === '/history'}
        />
        {state.canApprove ? (
          <NavLink
            href="/undo-requests"
            label="Undo requests"
            icon={UNDO_ICON}
            current={pathname === '/undo-requests'}
            {...(badge === undefined ? {} : { badge })}
          />
        ) : null}
      </nav>
    </div>
  );
}
