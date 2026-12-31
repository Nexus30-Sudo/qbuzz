'use client';

import { Alert, Button, SelectField, TextField, cn } from '@qbuzz/ui';
import { fallbackOf, newSliceId, totalOf, type SliceDraft } from '../lib/campaigns';
import { MoneyField } from './money-field';

export interface ChanceEditorProps {
  rows: readonly SliceDraft[];
  onChange: (rows: SliceDraft[]) => void;
  /** "Slice 2 label", "Result 2 · shown on the card"… */
  rowLabel: (index: number) => string;
  /** "slice" or "result", in the Remove buttons' names. */
  noun: string;
  min: number;
  max: number;
  addLabel: string;
  /** The wheel's colour dot beside each slice. */
  swatch?: (index: number) => string;
  fallbackId: string;
  onFallbackChange: (id: string) => void;
  fallbackLabel: string;
  fallbackHint: string;
  /** API errors for this game's settings, e.g. "Odds must total exactly 100%". */
  errors: readonly { path: string; message: string }[];
  errorTitle: string;
  fallbackError?: string | undefined;
  /** Two fields to a line at every width, for long row labels (approved results layout). */
  stacked?: boolean;
  /**
   * What each prize costs the business (QB-111): required while a prize budget is on. Errors by
   * row index, from the API or from checking what was typed.
   */
  costs?: { required: boolean; errors: ReadonlyMap<number, string> };
}

/**
 * The rows of a chance game: what each shows, its chance, its demo prize and stock, and which
 * no-prize row stands in when a prize runs out. Used by the wheel, the scratch card and the boxes.
 */
export function ChanceEditor({
  rows,
  onChange,
  rowLabel,
  noun,
  min,
  max,
  addLabel,
  swatch,
  fallbackId,
  onFallbackChange,
  fallbackLabel,
  fallbackHint,
  errors,
  errorTitle,
  fallbackError,
  stacked = false,
  costs,
}: ChanceEditorProps) {
  const total = totalOf(rows);
  const totalOk = total === 10_000;
  const empty = rows.filter((row) => row.prizeName.trim() === '');

  function update(id: string, change: Partial<SliceDraft>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));
  }

  return (
    <div className="flex flex-col gap-3">
      {errors.length > 0 ? (
        <Alert tone="danger" title={errorTitle}>
          <ul className="list-disc pl-5">
            {errors.map((item) => (
              <li key={`${item.path}:${item.message}`}>{item.message}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <ol className="flex flex-col gap-3">
        {rows.map((row, index) => {
          const hasPrize = row.prizeName.trim() !== '';
          const costError = costs?.errors.get(index);
          return (
            <li
              key={row.id}
              className={cn(
                'grid items-end gap-3 rounded-lg border p-3',
                costError === undefined ? 'border-line' : 'border-danger/50',
                stacked
                  ? 'grid-cols-[minmax(0,1fr)_7rem]'
                  : 'grid-cols-2 sm:grid-cols-[1.4fr_0.7fr_1.4fr_0.7fr_auto]',
              )}
            >
              <TextField
                label={rowLabel(index)}
                value={row.label}
                maxLength={40}
                onChange={(event) => update(row.id, { label: event.target.value })}
              />
              <TextField
                label="Chance %"
                inputMode="decimal"
                value={row.chance}
                onChange={(event) => update(row.id, { chance: event.target.value })}
              />
              <TextField
                label="Prize (demo)"
                placeholder="No prize"
                value={row.prizeName}
                maxLength={80}
                onChange={(event) => update(row.id, { prizeName: event.target.value })}
              />
              <TextField
                label="Stock"
                inputMode="numeric"
                disabled={!hasPrize}
                value={hasPrize ? row.stock : ''}
                onChange={(event) => update(row.id, { stock: event.target.value })}
              />
              {costs !== undefined && hasPrize ? (
                <div className="col-span-full border-t border-dashed border-line pt-3">
                  <MoneyField
                    inline
                    label={costs.required ? 'What one costs you' : 'What one costs you (optional)'}
                    value={row.cost}
                    error={costError}
                    onChange={(cost) => update(row.id, { cost })}
                  />
                </div>
              ) : null}
              <div
                className={cn(
                  'col-span-2 flex items-center justify-end gap-2 pb-1',
                  !stacked && 'sm:col-span-1',
                )}
              >
                {swatch === undefined ? null : (
                  <span
                    aria-hidden="true"
                    className="size-5 rounded-full border border-line"
                    style={{ backgroundColor: swatch(index) }}
                  />
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={rows.length <= min}
                  aria-label={`Remove ${noun} ${index + 1}`}
                  onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
                >
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={rows.length >= max}
          onClick={() =>
            onChange([
              ...rows,
              {
                id: newSliceId(),
                label: 'Try again',
                chance: '0',
                prizeName: '',
                stock: '',
                cost: '',
              },
            ])
          }
        >
          {addLabel}
        </Button>
        <p
          role="status"
          className={cn('text-sm font-semibold', totalOk ? 'text-success' : 'text-danger')}
        >
          Chances total {(total / 100).toFixed(2)}%{totalOk ? '' : ' (must be exactly 100%)'}
        </p>
      </div>
      <SelectField
        label={fallbackLabel}
        hint={fallbackHint}
        value={fallbackOf(rows, fallbackId)}
        error={fallbackError}
        onChange={(event) => onFallbackChange(event.target.value)}
        options={empty.map((row) => ({ value: row.id, label: row.label || `Unnamed ${noun}` }))}
      />
    </div>
  );
}
