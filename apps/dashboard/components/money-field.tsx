'use client';

import { cn } from '@qbuzz/ui';
import { useId, type InputHTMLAttributes } from 'react';

const CONTROL =
  'h-10 w-full rounded-md border bg-surface pr-3 pl-7 text-sm text-ink shadow-sm transition-colors duration-150 ' +
  'placeholder:text-ink-subtle focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-sunken';

export interface MoneyFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'onChange' | 'value'
> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string | undefined;
  error?: string | undefined;
  /** Label beside the field instead of above it (a prize's cost row). */
  inline?: boolean;
  /** The currency sign shown inside the field. */
  symbol?: string;
}

/** A sum of money in rupees, with the ₹ sign inside the field; hint and error as in TextField. */
export function MoneyField({
  label,
  value,
  onChange,
  hint,
  error,
  inline = false,
  symbol = '₹',
  className,
  ...rest
}: MoneyFieldProps) {
  const id = useId();
  const message = error ?? hint;
  const messageId =
    message === undefined ? undefined : `${id}-${error === undefined ? 'hint' : 'error'}`;
  const input = (
    <div className={cn('relative', inline ? 'w-32 flex-none' : 'w-44', className)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-ink-muted"
      >
        {symbol}
      </span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={messageId}
        className={cn(CONTROL, error === undefined ? 'border-line-strong' : 'border-danger')}
        {...rest}
      />
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5">
      {inline ? (
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={id} className="text-sm font-medium text-ink">
            {label}
          </label>
          {input}
        </div>
      ) : (
        <>
          <label htmlFor={id} className="text-sm font-medium text-ink">
            {label}
          </label>
          {input}
        </>
      )}
      {message === undefined ? null : (
        <p
          id={messageId}
          className={cn('text-sm', error === undefined ? 'text-ink-muted' : 'text-danger')}
        >
          {message}
        </p>
      )}
    </div>
  );
}
