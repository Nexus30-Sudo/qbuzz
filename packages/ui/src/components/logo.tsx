import { cn } from '../cn';

/**
 * QBUZZ wordmark: an original rounded "Q" whose tail becomes three short "buzz" strokes.
 * Drawn in code (no third-party artwork).
 */
export function Logo({ size = 'md', className }: { size?: 'md' | 'lg'; className?: string }) {
  const mark = size === 'lg' ? 'size-10' : 'size-8';
  const text = size === 'lg' ? 'text-2xl' : 'text-lg';
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 40 40" className={mark} role="img" aria-label="QBUZZ">
        <rect width="40" height="40" rx="12" fill="var(--qb-brand)" />
        <circle cx="19" cy="19" r="9" fill="none" stroke="var(--qb-on-brand)" strokeWidth="4" />
        <path d="M24 24l6 6" stroke="var(--qb-accent)" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M31 13.5h3M31.5 9l2.2-1.6M31.5 18l2.2 1.6"
          stroke="var(--qb-accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span className={cn('font-extrabold tracking-tight text-ink', text)} aria-hidden="true">
        QBUZZ
      </span>
    </span>
  );
}
