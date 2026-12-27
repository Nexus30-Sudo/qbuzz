'use client';

import type { CampaignAppearance } from '@qbuzz/contracts';
import { Button } from '@qbuzz/ui';
import { BoxStage, ScratchStage, type GameOutcome } from '@qbuzz/ui/games';
import {
  GAME_COPY,
  PlayStage,
  rotationFor,
  wheelThemeFor,
  type StagePhase,
  type StageResult,
  type StageSlice,
} from '@qbuzz/ui/spin-wheel';
import { useRef, useState } from 'react';

export interface PreviewSlice extends StageSlice {
  /** null for a no-prize slice. */
  prizeName: string | null;
}

/** The game shown in the preview, with what it needs beyond the slices or results. */
export type PreviewGame =
  | { type: 'spin-win'; spinDurationMs: number }
  | { type: 'scratch-win'; revealPercent: number }
  | { type: 'mystery-box'; boxCount: number };

/** Picks a slice by its chances. Used by the preview only; real results come from the server. */
export function pickByChance(slices: readonly PreviewSlice[], random: () => number = Math.random) {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.oddsPercent), 0);
  if (total <= 0) return Math.floor(random() * slices.length);
  let left = random() * total;
  for (let index = 0; index < slices.length; index += 1) {
    left -= Math.max(0, slices[index]?.oddsPercent ?? 0);
    if (left < 0) return index;
  }
  return slices.length - 1;
}

const PREVIEW_NOTE = 'Preview only. Real results come from our server.';
const AGAIN: Record<PreviewGame['type'], string> = {
  'spin-win': 'Spin again',
  'scratch-win': 'New card',
  'mystery-box': 'Play again',
};

/** "Preview on a phone": the customer screen in a phone frame, with a practice play. */
export function PhonePreview({
  appearance,
  businessLine,
  title,
  slices,
  game,
  notice,
}: {
  appearance: CampaignAppearance;
  businessLine: string;
  title: string;
  slices: readonly PreviewSlice[];
  game: PreviewGame;
  notice?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [phase, setPhase] = useState<StagePhase>('idle');
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<StageResult | null>(null);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  // A new round remounts the scratch card or the boxes.
  const [round, setRound] = useState(0);

  function show() {
    setScale(Math.min(1, (window.innerHeight - 112) / 844, (window.innerWidth - 32) / 402));
    setOpen(true);
    const element = dialog.current;
    if (element !== null && typeof element.showModal === 'function') element.showModal();
  }

  function reset() {
    setPhase('idle');
    setResult(null);
    setOutcome(null);
    setRound((value) => value + 1);
  }

  function decide(): GameOutcome {
    const slice = slices[pickByChance(slices)];
    return slice === undefined || slice.prizeName === null
      ? { isPrize: false, title: slice?.label ?? 'No prize', note: GAME_COPY[game.type].tomorrow }
      : { isPrize: true, title: slice.prizeName, note: PREVIEW_NOTE };
  }

  function spin() {
    const index = pickByChance(slices);
    const slice = slices[index];
    if (slice === undefined) return;
    setResult(
      slice.prizeName === null
        ? {
            sliceIndex: index,
            isPrize: false,
            title: slice.label,
            note: GAME_COPY['spin-win'].tomorrow,
          }
        : { sliceIndex: index, isPrize: true, title: slice.prizeName, note: PREVIEW_NOTE },
    );
    const pointer = wheelThemeFor(appearance.style, appearance.brand).pointerAngle;
    setRotation((from) => rotationFor(index, slices.length, from, 5, pointer));
    setPhase('spinning');
  }

  const shared = {
    frame: 'phone' as const,
    appearance,
    businessLine,
    title,
    ...(notice === undefined ? {} : { notice }),
  };
  const width = Math.round(390 * scale) + 12;
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={slices.length < 2}
        onClick={show}
        leadingIcon={
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <rect
              x="6"
              y="2.5"
              width="12"
              height="19"
              rx="2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path d="M10.5 18h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        }
      >
        Preview on a phone
      </Button>
      <dialog
        ref={dialog}
        aria-label="Phone preview"
        onClose={() => {
          setOpen(false);
          reset();
        }}
        className="m-auto max-h-none max-w-none overflow-visible border-0 bg-transparent p-0 backdrop:bg-[rgba(10,8,25,0.72)]"
      >
        {open ? (
          <div className="flex flex-col gap-3" style={{ width }}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-white">What customers see</p>
              <div className="flex gap-2">
                {phase === 'done' ? (
                  <Button type="button" size="sm" variant="secondary" onClick={reset}>
                    {AGAIN[game.type]}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => dialog.current?.close()}
                >
                  Close
                </Button>
              </div>
            </div>
            <div
              className="overflow-hidden rounded-[34px] border-[6px] border-[#0d0b18] bg-[#0d0b18] shadow-2xl"
              style={{ width, height: Math.round(844 * scale) + 12 }}
            >
              <div
                style={{
                  width: 390,
                  height: 844,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
              >
                {game.type === 'scratch-win' ? (
                  <ScratchStage
                    key={round}
                    {...shared}
                    results={slices}
                    revealPercent={game.revealPercent}
                    result={outcome}
                    canPlay
                    busy={false}
                    onPlay={() => setOutcome((current) => current ?? decide())}
                    onRevealed={() => setPhase('done')}
                  />
                ) : game.type === 'mystery-box' ? (
                  <BoxStage
                    key={round}
                    {...shared}
                    results={slices}
                    boxCount={game.boxCount}
                    result={outcome}
                    canPlay
                    busy={false}
                    onPick={() => setOutcome(decide())}
                    onOpened={() => setPhase('done')}
                  />
                ) : (
                  <PlayStage
                    {...shared}
                    slices={slices}
                    spinDurationMs={game.spinDurationMs}
                    phase={phase}
                    rotation={rotation}
                    result={result}
                    canSpin
                    busy={false}
                    onSpin={spin}
                    onSpinEnd={() => setPhase('done')}
                  />
                )}
              </div>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
