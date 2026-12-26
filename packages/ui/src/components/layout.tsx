'use client';

import { useState, type ComponentType, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../cn';
import { Logo } from './logo';

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-xl border border-line bg-surface shadow-sm', className)}
      {...rest}
    />
  );
}

export function CardHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div>
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description === undefined ? null : (
          <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {actions}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {description === undefined ? null : (
          <p className="mt-1 text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {actions === undefined ? null : <div className="flex gap-2">{actions}</div>}
    </header>
  );
}

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  current?: boolean;
}

type LinkLike = ComponentType<{
  href: string;
  className?: string;
  children: ReactNode;
  'aria-current'?: 'page';
}>;

export interface AppShellProps {
  productLabel: string;
  nav: readonly NavItem[];
  /** Pass the framework's link (e.g. next/link) for client-side navigation. */
  linkComponent?: LinkLike;
  topBar?: ReactNode;
  children: ReactNode;
}

function DefaultLink({
  children,
  ...props
}: {
  href: string;
  className?: string;
  children: ReactNode;
  'aria-current'?: 'page';
}) {
  return <a {...props}>{children}</a>;
}

/** Responsive shell: sidebar on desktop, collapsible drawer on mobile, skip link for keyboards. */
export function AppShell({
  productLabel,
  nav,
  linkComponent: Link = DefaultLink,
  topBar,
  children,
}: AppShellProps) {
  const [open, setOpen] = useState(false);
  // Desktop and mobile navigation are separate landmarks, so they need distinct names.
  const navigation = (label: string) => (
    <nav aria-label={label} className="flex flex-col gap-1 p-3">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current === true ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150',
            item.current === true
              ? 'bg-brand-soft text-brand-ink'
              : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
          )}
        >
          {item.icon === undefined ? null : <span aria-hidden="true">{item.icon}</span>}
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-md"
      >
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-line px-5">
          <Logo />
          <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink">
            {productLabel}
          </span>
        </div>
        {navigation('Main')}
      </aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:px-8">
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-md text-ink hover:bg-surface-sunken lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
          >
            <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-3">{topBar}</div>
        </header>
        {open ? (
          <div id="mobile-nav" className="border-b border-line bg-surface lg:hidden">
            {navigation('Main menu')}
          </div>
        ) : null}
        <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

/** Centered layout for sign-in, invitations and other single-task pages. */
export function FocusLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-canvas px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[56rem] -translate-x-1/2 rounded-full bg-gradient-to-tr from-violet-200 via-violet-100 to-honey-100 opacity-70 blur-3xl"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo size="lg" />
        </div>
        {children}
        {footer === undefined ? null : (
          <div className="mt-6 text-center text-sm text-ink-muted">{footer}</div>
        )}
      </div>
    </div>
  );
}
