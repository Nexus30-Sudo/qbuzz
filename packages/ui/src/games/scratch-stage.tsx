'use client';

import type { CampaignAppearance } from '@qbuzz/contracts';
import { useRef, useState, type ReactNode } from 'react';
import { Confetti, vibrate } from '../spin-wheel/celebration';
import { GAME_COPY, type ChanceRow } from '../spin-wheel/copy';
import { ChancesSheet, openStageSheet, StageBackdrop } from '../spin-wheel/play-stage';
import { stageThemeFor } from '../spin-wheel/themes';
import { ScratchCard } from './scratch-card';
import {
  GameFooter,
  GameHeader,
  GameTitle,
  PrizeAction,
  SafeKeepingNote,
  useConfettiBurst,
  useGameSound,
  type GameOutcome,
} from './stage-parts';
import { scratchThemeFor } from './themes';

export interface ScratchStageProps {
  appearance: CampaignAppearance;
  /** "Business · Location", shown at the top. */
  businessLine: string;
  title: string;
  /** Every result's chance, for Chances & rules. */
  results: readonly ChanceRow[];
  /** The card clears by itself once this share is scratched (30…90). */
  revealPercent: number;
  /** Known as soon as the server answers; the card shows it under the cover. */
  result: GameOutcome | null;
  /** Show the result without a cover: today's card was scratched on an earlier visit. */
  revealed?: boolean;
  /** False when the campaign is not open: the card cannot be scratched. */
  canPlay: boolean;
  /** Waiting for the server. */
  busy: boolean;
  /** The first touch on the card, or Reveal it all: the page asks the server for the result. */
  onPlay: () => void;
  /** The cover has cleared. */
  onRevealed?: () => void;
  /** Shown once a prize shows, e.g. "Show my voucher". */
  prizeAction?: { label: string; onClick: () => void };
  /** A short note under the title, e.g. that this is a demo campaign. */
  notice?: string;
  /** Alerts shown above the buttons (not open yet, errors). */
  children?: ReactNode;
  /** An extra button beside Chances & rules, e.g. "Your vouchers". */
  footerAction?: { label: string; onClick: () => void };
  /** Shown under the result, above Chances & rules: the visit feedback. */
  after?: ReactNode;
  frame?: 'page' | 'phone';
}

/**
 * The customer's Scratch & Win screen in the campaign's style. The result is decided by the server
 * the moment the customer starts scratching (or taps Reveal it all); scratching only shows it.
 */
export function ScratchStage({
  appearance,
  businessLine,
  title,
  results,
  revealPercent,
  result,
  revealed: revealedAtStart = false,
  canPlay,
  busy,
  onPlay,
  onRevealed,
  prizeAction,
  notice,
  children,
  footerAction,
  after,
  frame = 'page',
}: ScratchStageProps) {
  const { style, brand, effects } = appearance;
  const stage = stageThemeFor(style, brand);
  const theme = scratchThemeFor(style, brand);
  const copy = GAME_COPY['scratch-win'];
  const [revealed, setRevealed] = useState(revealedAtStart);
  const [share, setShare] = useState(0);
  const [wantsAll, setWantsAll] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const cardBox = useRef<HTMLDivElement>(null);
  const sound = useGameSound(stage, effects.sound);
  const confettiLayer = useRef<HTMLDivElement>(null);
  const confetti = useConfettiBurst(cardBox, confettiLayer);
  const startedRef = useRef(false);

  const clearing = !revealed && result !== null && (wantsAll || share >= revealPercent / 100);

  function start() {
    if (!canPlay || busy || result !== null) return;
    // Audio may only start from a touch, so it is unlocked here.
    if (sound.soundOn) sound.sounds.unlock();
    if (!startedRef.current && effects.vibration) vibrate(8);
    startedRef.current = true;
    onPlay();
  }

  function revealAll() {
    setWantsAll(true);
    if (result === null) start();
  }

  function cleared() {
    setRevealed(true);
    if (result?.isPrize === true) {
      if (sound.soundOn) sound.sounds.win();
      if (effects.vibration) vibrate([30, 50, 30]);
      if (effects.confetti) confetti.fire();
    } else if (sound.soundOn) {
      sound.sounds.lose();
    }
    onRevealed?.();
  }

  const won = revealed && result?.isPrize === true;
  const announcement = !revealed
    ? clearing
      ? 'Revealing your card…'
      : ''
    : result === null
      ? ''
      : result.isPrize
        ? `You won ${result.title}.`
        : `${result.title}. No prize this time.`;
  const hint = revealed
    ? won
      ? title
      : ''
    : canPlay
      ? busy && result === null
        ? 'Keep scratching…'
        : 'Scratch with your finger. The rest clears by itself.'
      : '';

  return (
    <StageBackdrop
      appearance={appearance}
      frame={frame}
      still={!effects.lights}
      front={
        <>
          <div
            ref={confettiLayer}
            aria-hidden="true"
            className={`pointer-events-none inset-0 z-10 overflow-hidden ${frame === 'page' ? 'fixed' : 'absolute'}`}
          >
            {effects.confetti ? (
              <Confetti
                burst={confetti.burst}
                colors={stage.confetti}
                shape={stage.confettiShape}
                originX={confetti.origin.x}
                originY={confetti.origin.y}
              />
            ) : null}
          </div>
          <ChancesSheet
            slices={results}
            sheet={sheet}
            rules={copy.rules}
            caption={copy.chancesCaption}
          />
        </>
      }
    >
      <GameHeader
        stage={stage}
        businessLine={businessLine}
        sound={effects.sound}
        soundOn={sound.pressed}
        onToggleSound={sound.toggleSound}
      />
      <GameTitle stage={stage} big={won}>
        {won ? 'You won' : title}
      </GameTitle>
      {hint === '' ? null : (
        <p className="mt-1.5 text-center text-sm font-semibold" style={{ color: stage.subtext }}>
          {hint}
        </p>
      )}
      {notice === undefined ? null : (
        <p
          className="mx-auto mt-3 rounded-2xl border px-3 py-1.5 text-center text-[13px] font-semibold"
          style={{ background: stage.chip, borderColor: stage.chipBorder, color: stage.text }}
        >
          {notice}
        </p>
      )}

      <div className="flex flex-1 items-center justify-center py-5">
        <div
          ref={cardBox}
          role="group"
          aria-label={
            revealed ? 'Your scratch card' : 'Scratch card. Scratch it, or use Reveal it all.'
          }
          className="w-full"
        >
          <ScratchCard
            theme={theme}
            titleFont={{
              fontFamily: stage.titleFont,
              fontWeight: stage.titleWeight,
              fontStyle: stage.titleItalic ? 'italic' : 'normal',
              textTransform: stage.titleUppercase ? 'uppercase' : 'none',
              letterSpacing: stage.titleLetterSpacing,
            }}
            result={result}
            revealed={revealed}
            clearing={clearing}
            disabled={!canPlay}
            onScratchStart={start}
            onProgress={setShare}
            onCleared={cleared}
          />
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex min-h-36 flex-none flex-col justify-end gap-3">
        {children}
        {!revealed && canPlay ? (
          <button
            type="button"
            onClick={revealAll}
            disabled={clearing}
            className="mx-auto inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-6 text-[15px] font-extrabold disabled:cursor-default"
            style={{ background: stage.chip, borderColor: stage.chipBorder, color: stage.text }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            Reveal it all
          </button>
        ) : null}
        {won && prizeAction !== undefined ? (
          <>
            <p className="text-center text-base font-bold">Your voucher is ready</p>
            <PrizeAction stage={stage} action={prizeAction} />
            <SafeKeepingNote stage={stage} />
          </>
        ) : null}
        {revealed && result !== null && result.note !== '' ? (
          <p className="text-center text-sm font-semibold" style={{ color: stage.subtext }}>
            {result.note}
          </p>
        ) : null}
        {after === undefined ? null : <div className="mt-3">{after}</div>}
        <GameFooter
          stage={stage}
          freeToday={canPlay && !revealed && result === null ? copy.freeToday : null}
          {...(footerAction === undefined ? {} : { footerAction })}
          onChances={() => openStageSheet(sheet)}
        />
      </div>
    </StageBackdrop>
  );
}
