'use client';

import {
  DEFAULT_REVEAL_PERCENT,
  type BrandColors,
  type CampaignAppearance,
  type GameType,
  type WheelStyle,
} from '@qbuzz/contracts';
import { Badge, Button, cn } from '@qbuzz/ui';
import { boxThemeFor, GiftBox, scratchThemeFor } from '@qbuzz/ui/games';
import { stageThemeFor, STYLE_INFO } from '@qbuzz/ui/spin-wheel';
import { useId, type ReactNode } from 'react';
import { GAME_CHOICES, GAME_NAMES, MAX_BOXES, MIN_BOXES, REVEAL_CHOICES } from '../lib/campaigns';
import { describeEffects } from './wheel-style-picker';

const ICONS: Record<GameType, ReactNode> = {
  'spin-win': (
    <>
      <circle cx="15" cy="17" r="11" />
      <path d="M15 6v22M5.5 11.5l19 11M5.5 22.5l19-11" />
      <path d="M12 2h6l-3 4z" fill="currentColor" />
    </>
  ),
  'scratch-win': (
    <>
      <rect x="3" y="7" width="24" height="17" rx="3" />
      <path d="M7 19l3.5-4.5 3 3 3.5-5 3 3.5 2.5-2.5" />
    </>
  ),
  'mystery-box': (
    <>
      <rect x="5" y="14" width="20" height="13" rx="2" />
      <rect x="3" y="9" width="24" height="5" rx="1.5" />
      <path d="M15 9v18" />
      <path d="M15 9c-2-4-6.5-5-6.5-2s4.5 2 6.5 2zM15 9c2-4 6.5-5 6.5-2s-4.5 2-6.5 2z" />
    </>
  ),
};

/** Spin & Win, Scratch & Win or Mystery Box (approved mockup "new campaign: choose the game"). */
export function GamePicker({
  value,
  onChange,
}: {
  value: GameType;
  onChange: (game: GameType) => void;
}) {
  const id = useId();
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="sr-only">Game</legend>
      {GAME_CHOICES.map(({ game, description, isNew }) => {
        const selected = game === value;
        return (
          <label
            key={game}
            aria-label={GAME_NAMES[game]}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-[14px] p-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand',
              selected
                ? 'border-2 border-brand bg-brand-soft'
                : 'border-[1.5px] border-line bg-surface',
            )}
          >
            <input
              type="radio"
              name={`${id}-game`}
              value={game}
              checked={selected}
              onChange={() => onChange(game)}
              aria-describedby={`${id}-${game}-about`}
              className="size-5 flex-none accent-brand"
            />
            <span
              aria-hidden="true"
              className={cn(
                'flex size-[52px] flex-none items-center justify-center rounded-[14px]',
                selected ? 'bg-brand text-on-brand' : 'bg-brand-soft text-brand',
              )}
            >
              <svg
                width="30"
                height="30"
                viewBox="0 0 30 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {ICONS[game]}
              </svg>
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn('text-[15px] text-ink', selected ? 'font-extrabold' : 'font-bold')}
                >
                  {GAME_NAMES[game]}
                </span>
                {isNew ? <Badge tone="success">New</Badge> : null}
              </span>
              <span id={`${id}-${game}-about`} className="text-[13px] leading-snug text-ink-muted">
                {description}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** 40, 60 or 80% scratched before the card clears; 60% is recommended. */
export function RevealChoices({
  value,
  onChange,
  disabled = false,
}: {
  value: number;
  onChange: (percent: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset
      className="m-0 grid min-w-0 grid-cols-3 gap-1 rounded-xl border-0 bg-surface-sunken p-1"
      disabled={disabled}
    >
      <legend className="sr-only">When the card clears</legend>
      {REVEAL_CHOICES.map((percent) => {
        const selected = percent === value;
        return (
          <label
            key={percent}
            className={cn(
              'flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-[9px] text-[15px] has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand',
              selected
                ? 'bg-surface font-extrabold text-ink shadow-sm ring-2 ring-brand'
                : 'font-bold text-ink-muted',
            )}
          >
            <input
              type="radio"
              name={`${id}-reveal`}
              value={percent}
              checked={selected}
              onChange={() => onChange(percent)}
              className="sr-only"
            />
            {percent}%
            {percent === DEFAULT_REVEAL_PERCENT ? (
              <span className="text-[11px] font-bold text-brand">Recommended</span>
            ) : null}
          </label>
        );
      })}
    </fieldset>
  );
}

function MiniBox({ filled }: { filled: boolean }) {
  return filled ? (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <rect x="5" y="14" width="20" height="13" rx="2" fill="#5634e6" />
      <rect x="3" y="9" width="24" height="5" rx="1.5" fill="#7b5cf0" />
      <rect x="13.5" y="9" width="3" height="18" fill="#ffd36b" />
      <path
        d="M15 9c-2-4-6.5-5-6.5-2s4.5 2 6.5 2zM15 9c2-4 6.5-5 6.5-2s-4.5 2-6.5 2z"
        fill="#ffd36b"
      />
    </svg>
  ) : (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
      <rect
        x="4"
        y="9"
        width="22"
        height="18"
        rx="3"
        fill="none"
        stroke="#c9c4da"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
    </svg>
  );
}

/** How many boxes customers pick from: 3 to 8. */
export function BoxCountField({
  value,
  onChange,
  disabled = false,
}: {
  value: number;
  onChange: (count: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          aria-label="Fewer boxes"
          disabled={disabled || value <= MIN_BOXES}
          onClick={() => onChange(value - 1)}
        >
          −
        </Button>
        <output
          aria-live="polite"
          className="min-w-9 text-center text-[28px] font-extrabold text-ink"
        >
          {value}
        </output>
        <Button
          type="button"
          variant="secondary"
          aria-label="More boxes"
          disabled={disabled || value >= MAX_BOXES}
          onClick={() => onChange(value + 1)}
        >
          +
        </Button>
        <span className="text-[15px] font-bold text-ink-muted">boxes</span>
      </div>
      <div aria-hidden="true" className="flex gap-1.5">
        {Array.from({ length: MAX_BOXES }, (_, index) => (
          <MiniBox key={index} filled={index < value} />
        ))}
      </div>
    </div>
  );
}

/** Style descriptions for the card and the boxes where the wheel's own would not fit. */
export const GAME_STYLE_MOODS: Partial<Record<WheelStyle, string>> = {
  cosmic: 'Glowing aurora colours, floating in space.',
};

/** A small scratch card or a pair of boxes in a style (decorative). */
export function GameThumb({
  game,
  style,
  brand,
  width,
}: {
  game: Exclude<GameType, 'spin-win'>;
  style: WheelStyle;
  brand?: BrandColors | undefined;
  width: number;
}) {
  if (game === 'mystery-box') {
    const theme = boxThemeFor(style, brand);
    return (
      <span aria-hidden="true" className="flex items-end" style={{ gap: width * 0.04 }}>
        <GiftBox palette={theme.boxes[0]} style={{ width: width * 0.5 }} />
        <GiftBox palette={theme.boxes[1]} style={{ width: width * 0.5 }} />
      </span>
    );
  }
  const theme = scratchThemeFor(style, brand);
  return (
    <span
      aria-hidden="true"
      className="inline-block flex-none"
      style={{
        width,
        height: Math.round((width * 252) / 342),
        padding: Math.max(2, Math.round(width * 0.018)),
        borderRadius: Math.round(width * 0.076),
        background: theme.frame,
        boxShadow: '0 10px 24px rgba(0,0,0,0.35)',
      }}
    >
      <span
        className="flex size-full items-center justify-center"
        style={{
          borderRadius: Math.round(width * 0.058),
          background: `linear-gradient(135deg, ${theme.foil.join(', ')})`,
        }}
      >
        <span
          className="rounded-full font-extrabold tracking-[0.08em]"
          style={{
            padding: `${Math.max(1, width * 0.012)}px ${Math.max(3, width * 0.035)}px`,
            background: theme.label[0],
            color: theme.label[1],
            fontSize: Math.max(6, Math.round(width * 0.045)),
          }}
        >
          SCRATCH
        </span>
      </span>
    </span>
  );
}

/** "Look and feel" in one row: the game in its style, the style's name and its effects. */
export function LookAndFeelRow({
  game,
  appearance,
  action,
}: {
  game: Exclude<GameType, 'spin-win'>;
  appearance: CampaignAppearance;
  action?: ReactNode;
}) {
  const { style, brand, effects } = appearance;
  return (
    <div className="flex items-center gap-4">
      <span
        aria-hidden="true"
        className="flex h-[76px] w-[108px] flex-none items-center justify-center rounded-xl"
        style={{ background: stageThemeFor(style, brand).background }}
      >
        <GameThumb game={game} style={style} brand={brand} width={78} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-base font-extrabold text-ink">{STYLE_INFO[style].name}</span>
        <span className="text-sm leading-snug text-ink-muted">
          {game === 'scratch-win'
            ? 'The card follows the campaign’s style.'
            : 'The boxes follow the campaign’s style.'}{' '}
          {describeEffects(effects, game)}.
        </span>
        {action}
      </span>
    </div>
  );
}
