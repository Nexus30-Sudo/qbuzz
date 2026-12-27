'use client';

import {
  DEFAULT_BRAND_COLORS,
  type BrandColors,
  type CampaignAppearance,
  type CelebrationEffects,
  type GameType,
  type WheelShine,
  type WheelStyle,
} from '@qbuzz/contracts';
import { cn } from '@qbuzz/ui';
import {
  brandStyle,
  SHINE_INFO,
  SpinWheel,
  stageThemeFor,
  STYLE_INFO,
  WHEEL_SHINE_ORDER,
  WHEEL_STYLE_ORDER,
  type BrandColorKey,
  type WheelSlice,
} from '@qbuzz/ui/spin-wheel';
import { useId, type ReactNode } from 'react';

/**
 * The style cards: each shows the merchant's own wheel in that style (or, through `preview`, the
 * scratch card or boxes), on its own background.
 */
export function WheelStyleChoices({
  value,
  onChange,
  slices,
  brand,
  shine = 'glossy',
  disabled = false,
  preview,
  moods = {},
}: {
  value: WheelStyle;
  onChange: (style: WheelStyle) => void;
  slices: readonly WheelSlice[];
  /** The business's colours, shown on the brand card (defaults until it picks its own). */
  brand?: BrandColors | undefined;
  /** The chosen shine, so every card shows it. */
  shine?: WheelShine;
  disabled?: boolean;
  /** What each card shows instead of the wheel (Scratch & Win, Mystery Box). */
  preview?: (style: WheelStyle, colors: BrandColors) => ReactNode;
  /** Descriptions that fit another game better than the wheel's. */
  moods?: Partial<Record<WheelStyle, string>>;
}) {
  const colors = brand ?? DEFAULT_BRAND_COLORS;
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
                style={{ background: stageThemeFor(style, colors).background }}
              >
                {preview === undefined ? (
                  <SpinWheel
                    className="w-[204px]"
                    wheelStyle={style}
                    brandColors={colors}
                    shine={shine}
                    slices={slices}
                    rotation={0}
                    spinning={false}
                    durationMs={0}
                    label={`${info.name} preview`}
                  />
                ) : (
                  preview(style, colors)
                )}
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
                  {moods[style] ?? info.mood}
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

/** Switches style; picking the brand style for the first time starts from the default colours. */
export function withStyle(appearance: CampaignAppearance, style: WheelStyle): CampaignAppearance {
  if (style !== 'brand' || appearance.brand !== undefined) return { ...appearance, style };
  return { ...appearance, style, brand: { ...DEFAULT_BRAND_COLORS } };
}

const COLOR_FIELDS: { key: BrandColorKey; label: string; hint: string }[] = [
  { key: 'main', label: 'Main colour', hint: 'Slices and frame' },
  { key: 'second', label: 'Second colour', hint: 'Every other slice' },
  { key: 'highlight', label: 'Highlight', hint: 'Lights, pointer and Spin buttons' },
];

const COLOR_NAMES: Record<BrandColorKey, string> = {
  main: 'main colour',
  second: 'second colour',
  highlight: 'highlight',
};

function joinWords(words: readonly string[]): string {
  return words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words.at(-1) ?? ''}`;
}

/** The three brand colours, with a note when one is used a shade darker so text stays readable. */
export function BrandColorFields({
  value,
  onChange,
  disabled = false,
}: {
  value: BrandColors;
  onChange: (brand: BrandColors) => void;
  disabled?: boolean;
}) {
  const adjusted = brandStyle(value).adjusted;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-normal text-ink-muted">
        Pick three colours. Slice labels switch between white and dark text by themselves, so they
        stay easy to read.
      </p>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={disabled}>
        <legend className="sr-only">Brand colours</legend>
        {COLOR_FIELDS.map((field) => (
          <label
            key={field.key}
            className={cn(
              'flex min-h-[52px] items-center gap-3 text-[15px] font-semibold text-ink',
              disabled ? 'cursor-default' : 'cursor-pointer',
            )}
          >
            <input
              type="color"
              value={value[field.key]}
              onChange={(event) => onChange({ ...value, [field.key]: event.target.value })}
              className="size-12 flex-none cursor-pointer rounded-xl border border-line-strong bg-surface p-0.5"
            />
            <span className="flex flex-col gap-0.5">
              {field.label}
              <span className="text-[13px] font-medium text-ink-muted">
                {field.hint} · {value[field.key]}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <p
        role="status"
        aria-live="polite"
        className={cn(
          'text-[13px] leading-normal font-semibold',
          adjusted.length === 0 ? 'text-success' : 'text-warning',
        )}
      >
        {adjusted.length === 0
          ? 'All three colours keep labels easy to read.'
          : `We use a slightly darker shade of your ${joinWords(adjusted.map((key) => COLOR_NAMES[key]))} so text on it stays easy to read.`}
      </p>
    </div>
  );
}

/** Glossy, Soft or Flat, each with a small preview of the chosen style at that shine. */
export function ShineChoices({
  value,
  onChange,
  style,
  brand,
  slices,
  disabled = false,
}: {
  value: WheelShine;
  onChange: (shine: WheelShine) => void;
  style: WheelStyle;
  brand?: BrandColors | undefined;
  slices: readonly WheelSlice[];
  disabled?: boolean;
}) {
  const id = useId();
  const colors = brand ?? DEFAULT_BRAND_COLORS;
  return (
    <div className="flex flex-col gap-2.5">
      <fieldset className="m-0 grid min-w-0 grid-cols-3 gap-2 border-0 p-0" disabled={disabled}>
        <legend className="sr-only">Shine</legend>
        {WHEEL_SHINE_ORDER.map((shine) => {
          const selected = shine === value;
          return (
            <label
              key={shine}
              className={cn(
                'relative flex min-w-0 flex-col items-center gap-1.5 rounded-[14px] border-2 px-1 pt-2 pb-2.5 text-sm font-bold text-ink has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand',
                selected ? 'border-brand bg-brand-soft' : 'border-line bg-surface',
                disabled ? 'cursor-default' : 'cursor-pointer',
              )}
            >
              <input
                type="radio"
                name={`${id}-shine`}
                value={shine}
                checked={selected}
                onChange={() => onChange(shine)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="flex size-[76px] items-center justify-center rounded-xl"
                style={{ background: stageThemeFor(style, colors).background }}
              >
                <SpinWheel
                  className="w-[68px]"
                  wheelStyle={style}
                  brandColors={colors}
                  shine={shine}
                  slices={slices}
                  rotation={0}
                  spinning={false}
                  durationMs={0}
                  label={`${SHINE_INFO[shine].name} preview`}
                />
              </span>
              {SHINE_INFO[shine].name}
            </label>
          );
        })}
      </fieldset>
      <p className="text-[13px] leading-normal font-semibold text-ink-muted">
        {SHINE_INFO[value].name}: {SHINE_INFO[value].hint.charAt(0).toLowerCase()}
        {SHINE_INFO[value].hint.slice(1)}
      </p>
    </div>
  );
}

type EffectInfo = { key: keyof CelebrationEffects; label: string; hint: string };

const CONFETTI: EffectInfo = {
  key: 'confetti',
  label: 'Confetti on a win',
  hint: 'In the style’s own colours',
};
const TWINKLE: EffectInfo = {
  key: 'lights',
  label: 'Twinkling lights',
  hint: 'Sparkles twinkle behind the game',
};
const FANFARE: EffectInfo = {
  key: 'sound',
  label: 'Sound effects',
  hint: 'A fanfare on a win; customers can mute',
};

/** The effects each game offers, in words that fit it. */
const EFFECTS: Record<GameType, readonly EffectInfo[]> = {
  'spin-win': [
    { key: 'lights', label: 'Chasing lights', hint: 'Bulbs run around the rim' },
    CONFETTI,
    { key: 'sound', label: 'Sound effects', hint: 'Ticks and a fanfare; customers can mute' },
    { key: 'vibration', label: 'Vibration', hint: 'A tap on each tick, on phones that allow it' },
  ],
  'scratch-win': [
    TWINKLE,
    CONFETTI,
    FANFARE,
    {
      key: 'vibration',
      label: 'Vibration',
      hint: 'A tap when scratching starts and on a win, on phones that allow it',
    },
  ],
  'mystery-box': [
    TWINKLE,
    CONFETTI,
    FANFARE,
    {
      key: 'vibration',
      label: 'Vibration',
      hint: 'A tap when a box is picked and on a win, on phones that allow it',
    },
  ],
};

/** What happens around the game. Customers who prefer less motion always get a calm version. */
export function CelebrationChoices({
  value,
  onChange,
  disabled = false,
  game = 'spin-win',
}: {
  value: CelebrationEffects;
  onChange: (effects: CelebrationEffects) => void;
  disabled?: boolean;
  game?: GameType;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0" disabled={disabled}>
      <legend className="sr-only">Celebration effects</legend>
      {EFFECTS[game].map((effect) => (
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
export function describeEffects(effects: CelebrationEffects, game: GameType = 'spin-win'): string {
  const on = [
    effects.lights && (game === 'spin-win' ? 'chasing lights' : 'twinkling lights'),
    effects.confetti && 'confetti',
    effects.sound && 'sound',
    effects.vibration && 'vibration',
  ].filter((item): item is string => typeof item === 'string');
  if (on.length === 0) return 'No effects';
  const text =
    on.length === 1 ? (on[0] ?? '') : `${on.slice(0, -1).join(', ')} and ${on.at(-1) ?? ''}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
