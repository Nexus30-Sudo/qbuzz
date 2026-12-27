'use client';

import { useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { createCelebrationSounds } from '../spin-wheel/celebration';
import {
  readSoundPreference,
  saveSoundPreference,
  stageChipStyle,
  stageTitleFont,
} from '../spin-wheel/play-stage';
import type { StageTheme } from '../spin-wheel/themes';

/** What the server decided, in words for the customer. */
export interface GameOutcome {
  isPrize: boolean;
  /** The prize for a win; the result's label otherwise. */
  title: string;
  /** One short line under the result, e.g. when to come back. */
  note: string;
}

/** The style's sounds, and the customer's mute choice (shared with the wheel). */
export function useGameSound(stage: StageTheme, enabled: boolean) {
  const [soundOn, setSoundOn] = useState(readSoundPreference);
  const sounds = useMemo(() => createCelebrationSounds(stage.sound), [stage.sound]);
  useEffect(() => () => sounds.close(), [sounds]);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    saveSoundPreference(next);
    if (next) sounds.unlock();
  };
  return {
    soundOn: enabled && soundOn,
    sounds,
    toggleSound,
    /** The button's pressed state, whatever the campaign allows. */
    pressed: soundOn,
  };
}

/**
 * Confetti that bursts from the middle of `target`, in unscaled pixels of `layer` (the stage's
 * confetti layer). Returns the burst count and origin to render, and the function that fires it.
 */
export function useConfettiBurst(
  target: RefObject<HTMLElement | null>,
  layer: RefObject<HTMLElement | null>,
) {
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [burst, setBurst] = useState(0);
  const fire = () => {
    const box = target.current?.getBoundingClientRect();
    const element = layer.current;
    const area = element?.getBoundingClientRect();
    if (box !== undefined && element !== null && area !== undefined) {
      // The dashboard preview is scaled down; confetti positions are in unscaled pixels.
      const scale = area.width > 0 ? element.offsetWidth / area.width : 1;
      setOrigin({
        x: (box.left + box.width / 2 - area.left) * scale,
        y: (box.top + box.height / 2 - area.top) * scale,
      });
    }
    setBurst((value) => value + 1);
  };
  return { origin, burst, fire };
}

export function GameHeader({
  stage,
  businessLine,
  sound,
  soundOn,
  onToggleSound,
}: {
  stage: StageTheme;
  businessLine: string;
  /** The campaign has sound effects: show the mute button. */
  sound: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <p className="text-sm font-bold" style={{ color: stage.subtext }}>
        {businessLine}
      </p>
      {sound ? (
        <button
          type="button"
          aria-pressed={soundOn}
          aria-label="Sound effects"
          onClick={onToggleSound}
          className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border"
          style={stageChipStyle(stage)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
            <path
              d={
                soundOn
                  ? 'M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'
                  : 'M16 9.5l5 5M21 9.5l-5 5'
              }
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

/** The screen's heading in the style's title font; `big` for "You won". */
export function GameTitle({
  stage,
  big = false,
  children,
}: {
  stage: StageTheme;
  big?: boolean;
  children: ReactNode;
}) {
  return (
    <h1
      className="mt-3.5 text-center leading-[1.08] text-balance"
      style={{
        ...stageTitleFont(stage),
        fontSize: stage.titleSize + (big ? 8 : 0),
        textTransform: stage.titleUppercase ? 'uppercase' : 'none',
        letterSpacing: stage.titleLetterSpacing,
        backgroundImage: stage.titleGradient,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
      }}
    >
      {children}
    </h1>
  );
}

/** The big button after a prize shows, e.g. "Show my voucher", in the style's colours. */
export function PrizeAction({
  stage,
  action,
}: {
  stage: StageTheme;
  action: { label: string; onClick: () => void };
}) {
  return (
    <button
      type="button"
      onClick={action.onClick}
      className="mx-auto inline-flex min-h-[54px] cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-8 text-lg"
      style={{
        ...stageTitleFont(stage),
        background: stage.cta[0],
        color: stage.cta[1],
        borderColor: stage.cta[2],
        boxShadow: stage.cta[3],
        textTransform: stage.titleUppercase ? 'uppercase' : 'none',
      }}
    >
      {action.label}
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="m9 6 6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

const SHIELD_ICON = 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z';

/** "It stays on this page…", under a prize. */
export function SafeKeepingNote({ stage }: { stage: StageTheme }) {
  return (
    <p
      className="mx-auto flex max-w-[330px] items-start gap-2 text-[13px] leading-normal font-semibold"
      style={{ color: stage.subtext }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="mt-px flex-none"
      >
        <path
          d={SHIELD_ICON}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>It stays on this page. Scan the shop’s QR code again any day to see it.</span>
    </p>
  );
}

/** "1 free card today", an extra button, and Chances & rules. */
export function GameFooter({
  stage,
  freeToday,
  footerAction,
  onChances,
}: {
  stage: StageTheme;
  freeToday: string | null;
  footerAction?: { label: string; onClick: () => void };
  onChances: () => void;
}) {
  const chip = stageChipStyle(stage);
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2">
      {freeToday === null ? null : (
        <span className="text-sm font-bold" style={{ color: stage.subtext }}>
          {freeToday}
        </span>
      )}
      {footerAction === undefined ? null : (
        <button
          type="button"
          onClick={footerAction.onClick}
          className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
          style={chip}
        >
          {footerAction.label}
        </button>
      )}
      <button
        type="button"
        onClick={onChances}
        className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
        style={chip}
      >
        Chances &amp; rules
      </button>
    </div>
  );
}
