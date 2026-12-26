'use client';

import type { CelebrationEffects, WheelStyle } from '@qbuzz/contracts';
import { cn } from '@qbuzz/ui';
import {
  SpinWheel,
  STAGE_THEMES,
  STYLE_INFO,
  WHEEL_STYLE_ORDER,
  type WheelSlice,
} from '@qbuzz/ui/spin-wheel';
import { useId } from 'react';

/** The style cards: each shows the merchant's own wheel in that style, on its own background. */
export function WheelStyleChoices({
  value,
  onChange,
  slices,
  disabled = false,
}: {
  value: WheelStyle;
  onChange: (style: WheelStyle) => void;
  slices: readonly WheelSlice[];
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="mb-3 text-[13px] font-bold tracking-[0.06em] text-ink-muted uppercase">
        {WHEEL_STYLE_ORDER.length} styles
      </legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-[18px]">
        {WHEEL_STYLE_ORDER.map((style) => {
          const info = STYLE_INFO[style];
          const selected = style === value;
          return (
            <label
              key={style}
              className={cn(
                'relative flex min-w-0 flex-col overflow-hidden rounded-[18px] border-2 bg-surface has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-brand',
                selected
                  ? 'border-brand shadow-[0_10px_30px_rgba(86,52,230,0.22)]'
                  : 'border-line shadow-[0_1px_2px_rgba(27,23,41,0.06)]',
                disabled ? 'cursor-default' : 'cursor-pointer',
              )}
            >
              <input
                type="radio"
                name={`${id}-style`}
                value={style}
                checked={selected}
                onChange={() => onChange(style)}
                aria-labelledby={`${id}-${style}-name`}
                aria-describedby={`${id}-${style}-mood ${id}-${style}-best`}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="flex h-[236px] items-center justify-center"
                style={{ background: STAGE_THEMES[style].background }}
              >
                <SpinWheel
                  className="w-[204px]"
                  wheelStyle={style}
                  slices={slices}
                  rotation={0}
                  spinning={false}
                  durationMs={0}
                  label={`${info.name} preview`}
                />
              </span>
              <span className="flex flex-col gap-2 px-[18px] pt-4 pb-[18px]">
                <span className="flex items-center justify-between gap-2">
                  <span id={`${id}-${style}-name`} className="text-[17px] font-extrabold text-ink">
                    {info.name}
                  </span>
                  {selected ? (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center gap-1 rounded-full bg-brand px-2.5 py-1 text-xs font-bold text-on-brand"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12">
                        <path
                          d="M2.5 6.2l2.3 2.3 4.7-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Selected
                    </span>
                  ) : null}
                </span>
                <span id={`${id}-${style}-mood`} className="text-sm leading-[1.45] text-ink-muted">
                  {info.mood}
                </span>
                <span id={`${id}-${style}-best`} className="mt-0.5 flex flex-wrap gap-1.5">
                  <span className="sr-only">Good for:</span>
                  {info.bestFor.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-semibold text-ink"
                    >
                      {tag}
                    </span>
                  ))}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const EFFECTS: { key: keyof CelebrationEffects; label: string; hint: string }[] = [
  { key: 'lights', label: 'Chasing lights', hint: 'Bulbs run around the rim' },
  { key: 'confetti', label: 'Confetti on a win', hint: 'In the style’s own colours' },
  { key: 'sound', label: 'Sound effects', hint: 'Ticks and a fanfare; customers can mute' },
  { key: 'vibration', label: 'Vibration', hint: 'A tap on each tick, on phones that allow it' },
];

/** What happens around the spin. Customers who prefer less motion always get a calm version. */
export function CelebrationChoices({
  value,
  onChange,
  disabled = false,
}: {
  value: CelebrationEffects;
  onChange: (effects: CelebrationEffects) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0" disabled={disabled}>
      <legend className="sr-only">Celebration effects</legend>
      {EFFECTS.map((effect) => (
        <label
          key={effect.key}
          className={cn(
            'flex min-h-12 items-center justify-between gap-3 text-[15px] font-semibold text-ink',
            disabled ? 'cursor-default' : 'cursor-pointer',
          )}
        >
          <span className="flex flex-col gap-0.5">
            {effect.label}
            <span className="text-[13px] font-medium text-ink-muted">{effect.hint}</span>
          </span>
          <input
            type="checkbox"
            checked={value[effect.key]}
            onChange={() => onChange({ ...value, [effect.key]: !value[effect.key] })}
            className="size-[22px] flex-none accent-brand"
          />
        </label>
      ))}
    </fieldset>
  );
}

/** "Lights, confetti and sound" — the effects that are on, in words. */
export function describeEffects(effects: CelebrationEffects): string {
  const on = [
    effects.lights && 'chasing lights',
    effects.confetti && 'confetti',
    effects.sound && 'sound',
    effects.vibration && 'vibration',
  ].filter((item): item is string => typeof item === 'string');
  if (on.length === 0) return 'No effects';
  const text =
    on.length === 1 ? (on[0] ?? '') : `${on.slice(0, -1).join(', ')} and ${on.at(-1) ?? ''}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
