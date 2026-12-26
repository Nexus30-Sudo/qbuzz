import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted',
  brand: 'bg-brand-soft text-brand-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

export function Badge({
  tone = 'neutral',
  className,
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        BADGE_TONES[tone],
        className,
      )}
      {...rest}
    />
  );
}

const ALERT_TONES: Record<Exclude<Tone, 'neutral' | 'brand'>, string> = {
  success: 'border-success/30 bg-success-soft',
  warning: 'border-warning/30 bg-warning-soft',
  danger: 'border-danger/30 bg-danger-soft',
  info: 'border-info/30 bg-info-soft',
};

export interface AlertProps {
  tone?: Exclude<Tone, 'neutral' | 'brand'>;
  title: string;
  children?: ReactNode;
  className?: string;
}

/** Errors are announced immediately (role=alert); other tones politely (role=status). */
export function Alert({ tone = 'info', title, children, className }: AlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('rounded-lg border px-4 py-3 text-sm text-ink', ALERT_TONES[tone], className)}
    >
      <p className="font-semibold">{title}</p>
      {children === undefined ? null : <div className="mt-1 text-ink-muted">{children}</div>}
    </div>
  );
}

export function Spinner({
  size = 'md',
  label = 'Loading',
}: {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}) {
  const dimension = { sm: 'size-4', md: 'size-6', lg: 'size-10' }[size];
  return (
    <span role="status" className="inline-flex items-center">
      <svg
        className={cn('animate-spin', dimension)}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-surface-sunken', className)}
    />
  );
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-surface px-6 py-12 text-center">
      {icon === undefined ? null : (
        <div
          className="mb-4 grid size-12 place-items-center rounded-full bg-brand-soft text-brand-ink"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description === undefined ? null : (
        <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>
      )}
      {action === undefined ? null : <div className="mt-5">{action}</div>}
    </div>
  );
}
