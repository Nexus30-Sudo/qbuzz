'use client';

import type { CampaignAppearance } from '@qbuzz/contracts';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Confetti, vibrate } from '../spin-wheel/celebration';
import { GAME_COPY, type ChanceRow } from '../spin-wheel/copy';
import { ChancesSheet, openStageSheet, StageBackdrop } from '../spin-wheel/play-stage';
import { prefersReducedMotion } from '../spin-wheel/spin-wheel';
import { stageThemeFor } from '../spin-wheel/themes';
import { BoxLid, GiftBox, OpenBoxBody } from './gift-box';
import { ResultFaceContent } from './result-face';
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
import { boxThemeFor, type BoxTheme } from './themes';

/** How long the box takes to open before the result is celebrated. */
export const OPEN_MS = 1100;

/** Columns that keep 3 to 8 boxes on one phone screen. */
export function boxColumns(count: number): number {
  if (count === 4) return 2;
  return count <= 6 ? 3 : 4;
}

/** Which of the style's two box palettes a box uses: a checkerboard across the grid. */
export function boxPalette(index: number, columns: number): 0 | 1 {
  return (Math.floor(index / columns) + (index % columns)) % 2 === 0 ? 0 : 1;
}

export interface BoxStageProps {
  appearance: CampaignAppearance;
  /** "Business · Location", shown at the top. */
  businessLine: string;
  title: string;
  /** Every result's chance, for Chances & rules. */
  results: readonly ChanceRow[];
  /** 3 to 8 boxes. */
  boxCount: number;
  /** The box that was opened (0-based), when today's box was opened on an earlier visit. */
  choice?: number | null;
  /** Known as soon as the server answers. */
  result: GameOutcome | null;
  /** Today's box was opened on an earlier visit: show it open at once. */
  opened?: boolean;
  /** False when the campaign is not open: the boxes cannot be opened. */
  canPlay: boolean;
  /** Waiting for the server. */
  busy: boolean;
  /** A box was tapped: the page asks the server, sending which one. */
  onPick: (box: number) => void;
  /** The box has finished opening. */
  onOpened?: () => void;
  /** Shown once a prize shows, e.g. "Show my voucher". */
  prizeAction?: { label: string; onClick: () => void };
  notice?: string;
  children?: ReactNode;
  footerAction?: { label: string; onClick: () => void };
  /** Shown under the result, above Chances & rules: the visit feedback. */
  after?: ReactNode;
  frame?: 'page' | 'phone';
}

/** The opened box: rays, the lid flying off and the result rising out of the box. */
function OpenScene({
  theme,
  palette,
  result,
  titleFont,
  animate,
}: {
  theme: BoxTheme;
  palette: 0 | 1;
  result: GameOutcome;
  titleFont: CSSProperties;
  animate: boolean;
}) {
  const colors = theme.boxes[palette];
  const motion = (animation: string) => (animate ? animation : undefined);
  return (
    <div
      role="img"
      aria-label={`Your box is open: ${result.title}`}
      className="relative mx-auto aspect-[340/330] w-full max-w-[340px]"
    >
      <div
        aria-hidden="true"
        className={`absolute top-0 left-[1.5%] h-full w-[97%] rounded-full ${motion('motion-safe:animate-[qbz-rays-in_900ms_ease-out_both]') ?? ''}`}
        style={{
          background: `repeating-conic-gradient(from 0deg at 50% 50%, ${theme.rays} 0deg 7deg, transparent 7deg 22deg)`,
          WebkitMaskImage: 'radial-gradient(circle, #000000 22%, transparent 68%)',
          maskImage: 'radial-gradient(circle, #000000 22%, transparent 68%)',
        }}
      />
      <BoxLid
        palette={colors}
        className={`absolute top-[1.5%] left-[-8.5%] w-[55.9%] ${motion('motion-safe:animate-[qbz-lid-off_700ms_cubic-bezier(0.2,0.8,0.3,1)_both]') ?? ''}`}
        style={{ transform: 'rotate(-20deg) scale(0.72)', transformOrigin: '50% 70%' }}
      />
      <div
        className={`absolute top-[21.2%] left-[17.6%] flex h-[45.5%] w-[64.7%] flex-col items-center justify-center gap-1 rounded-[18px] px-3 text-center ${motion('motion-safe:animate-[qbz-prize-rise_800ms_cubic-bezier(0.2,0.9,0.25,1.2)_150ms_both]') ?? ''}`}
        style={{
          background: theme.face.surface,
          color: theme.face.text,
          boxShadow: `0 0 0 3px ${colors.knot}, 0 18px 36px rgba(0,0,0,0.35)`,
          transform: 'rotate(-3deg)',
        }}
      >
        <ResultFaceContent face={theme.face} titleFont={titleFont} result={result} size={26} />
      </div>
      <OpenBoxBody palette={colors} className="absolute top-[60.6%] left-[19.1%] w-[61.8%]" />
    </div>
  );
}

/**
 * The customer's Mystery Box screen in the campaign's style. Every box has the same chances: the
 * server decides when one is opened, and only that box is ever shown open.
 */
export function BoxStage({
  appearance,
  businessLine,
  title,
  results,
  boxCount,
  choice = null,
  result,
  opened = false,
  canPlay,
  busy,
  onPick,
  onOpened,
  prizeAction,
  notice,
  children,
  footerAction,
  after,
  frame = 'page',
}: BoxStageProps) {
  const { style, brand, effects } = appearance;
  const stage = stageThemeFor(style, brand);
  const theme = boxThemeFor(style, brand);
  const copy = GAME_COPY['mystery-box'];
  const columns = boxColumns(boxCount);
  // The box tapped on this visit; on a later visit, the one that was opened.
  const [picked, setPicked] = useState<number | null>(null);
  const [calm] = useState(prefersReducedMotion);
  const sheet = useRef<HTMLDialogElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const sound = useGameSound(stage, effects.sound);
  const confettiLayer = useRef<HTMLDivElement>(null);
  const confetti = useConfettiBurst(scene, confettiLayer);
  // Opened: the server has answered. Waiting: a box was tapped and the answer is on its way. An
  // answer without a result (an error) gives the boxes back.
  const openedNow = !opened && picked !== null && result !== null;
  const phase = opened || openedNow ? 'open' : picked !== null && busy ? 'waiting' : 'pick';
  const shown = opened ? (choice ?? 0) : (picked ?? 0);
  const animate = openedNow && !calm;

  // The latest celebration, for the timer below.
  const celebration = useRef<() => void>(() => undefined);
  useEffect(() => {
    celebration.current = () => {
      if (result === null) return;
      if (result.isPrize) {
        if (sound.soundOn) sound.sounds.win();
        if (effects.vibration) vibrate([30, 50, 30]);
        if (effects.confetti) confetti.fire();
      } else if (sound.soundOn) {
        sound.sounds.lose();
      }
      onOpened?.();
    };
  });

  // Celebrate once the opening has played (straight away with reduced motion).
  useEffect(() => {
    if (!openedNow) return;
    const timer = setTimeout(() => celebration.current(), calm ? 0 : OPEN_MS);
    return () => clearTimeout(timer);
  }, [openedNow, calm]);

  function pick(index: number) {
    if (!canPlay || busy || phase !== 'pick') return;
    if (sound.soundOn) sound.sounds.unlock();
    if (effects.vibration) vibrate(8);
    setPicked(index);
    onPick(index);
  }

  const won = phase === 'open' && result?.isPrize === true;
  const hint =
    phase === 'open'
      ? won
        ? title
        : ''
      : phase === 'waiting'
        ? 'Opening your box…'
        : canPlay
          ? 'Pick a box. What’s inside is yours.'
          : '';
  const announcement =
    phase === 'waiting'
      ? 'Opening your box…'
      : phase === 'open' && result !== null && !opened
        ? result.isPrize
          ? `You won ${result.title}.`
          : `${result.title}. No prize this time.`
        : '';
  const titleFont = {
    fontFamily: stage.titleFont,
    fontWeight: stage.titleWeight,
    fontStyle: stage.titleItalic ? 'italic' : 'normal',
    textTransform: stage.titleUppercase ? ('uppercase' as const) : ('none' as const),
    letterSpacing: stage.titleLetterSpacing,
  };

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

      <div ref={scene} className="flex flex-1 flex-col items-center justify-center gap-5 py-5">
        {phase === 'open' && result !== null ? (
          <OpenScene
            theme={theme}
            palette={boxPalette(shown, columns)}
            result={result}
            titleFont={titleFont}
            animate={animate}
          />
        ) : (
          <>
            <div
              role="group"
              aria-label="Boxes"
              className="mx-auto flex w-full max-w-[350px] flex-wrap justify-center gap-x-4 gap-y-3"
            >
              {Array.from({ length: boxCount }, (_, index) => {
                const chosen = phase === 'waiting' && picked === index;
                return (
                  <button
                    key={index}
                    type="button"
                    aria-label={`Open box ${index + 1}`}
                    disabled={!canPlay || busy || phase !== 'pick'}
                    onClick={() => pick(index)}
                    className="relative flex aspect-[160/168] cursor-pointer items-end justify-center rounded-[22px] transition-opacity duration-300 disabled:cursor-default"
                    style={{
                      // A full row's share of the width, so a shorter last row stays centred.
                      width: `calc((100% - ${columns - 1}rem) / ${columns})`,
                      background: `radial-gradient(closest-side at 50% 58%, ${theme.glow}, transparent)`,
                      opacity: phase === 'waiting' && !chosen ? 0.45 : 1,
                    }}
                  >
                    <GiftBox
                      palette={theme.boxes[boxPalette(index, columns)]}
                      className={
                        chosen
                          ? 'w-[88%] origin-bottom motion-safe:animate-[qbz-box-shake_520ms_ease-in-out_infinite]'
                          : 'w-[88%] motion-safe:animate-[qbz-bob_3.2s_ease-in-out_infinite]'
                      }
                      style={{ animationDelay: chosen ? '0s' : `${(-index * 0.45).toFixed(2)}s` }}
                    />
                  </button>
                );
              })}
            </div>
            <p
              className="mx-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold"
              style={{ background: stage.chip, borderColor: stage.chipBorder, color: stage.text }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0L5 7zM19 7l-3 6a3 3 0 0 0 6 0l-3-6z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Every box has the same chances
            </p>
          </>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex min-h-28 flex-none flex-col justify-end gap-3">
        {children}
        {won && prizeAction !== undefined ? (
          <>
            <p className="text-center text-base font-bold">Your voucher is ready</p>
            <PrizeAction stage={stage} action={prizeAction} />
            <SafeKeepingNote stage={stage} />
          </>
        ) : null}
        {phase === 'open' && result !== null && result.note !== '' ? (
          <p className="text-center text-sm font-semibold" style={{ color: stage.subtext }}>
            {result.note}
          </p>
        ) : null}
        {after === undefined ? null : <div className="mt-3">{after}</div>}
        <GameFooter
          stage={stage}
          freeToday={canPlay && phase === 'pick' ? copy.freeToday : null}
          {...(footerAction === undefined ? {} : { footerAction })}
          onChances={() => openStageSheet(sheet)}
        />
      </div>
    </StageBackdrop>
  );
}
