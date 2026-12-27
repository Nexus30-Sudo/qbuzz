'use client';

import type { CampaignAppearance } from '@qbuzz/contracts';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '../cn';
import { Confetti, createCelebrationSounds, vibrate } from './celebration';
import { GAME_COPY, PLAY_RULES, type ChanceRow } from './copy';
import { SpinWheel, type WheelSlice } from './spin-wheel';
import { stageDecor } from './stage';
import { stageThemeFor, wheelThemeFor, type StageTheme } from './themes';

export interface StageSlice extends WheelSlice {
  /** Chance in percent, listed under Chances & rules. */
  oddsPercent: number;
}

export interface StageResult {
  sliceIndex: number;
  isPrize: boolean;
  /** The prize for a win; the slice label otherwise. */
  title: string;
  /** One short line under the title, e.g. the demo notice. */
  note: string;
}

export type StagePhase = 'idle' | 'spinning' | 'done';

export interface PlayStageProps {
  appearance: CampaignAppearance;
  /** "Business · Location", shown at the top. */
  businessLine: string;
  title: string;
  slices: readonly StageSlice[];
  spinDurationMs: number;
  phase: StagePhase;
  rotation: number;
  /** Known as soon as the server answers; shown once the wheel stops. */
  result: StageResult | null;
  /** False when the campaign is not open: no Spin buttons. */
  canSpin: boolean;
  /** Waiting for the server: the Spin buttons stay disabled. */
  busy: boolean;
  onSpin: () => void;
  onSpinEnd: () => void;
  /** A short note under the title, e.g. that this is a demo campaign. */
  notice?: string;
  /** Alerts shown above the Spin button (not open yet, errors). */
  children?: ReactNode;
  /** An extra button beside Chances & rules, e.g. "Your vouchers". */
  footerAction?: { label: string; onClick: () => void };
  /** Shown under the result, above Chances & rules: the visit feedback. */
  after?: ReactNode;
  /** page: fills the screen (customer app). phone: a fixed 390×844 frame (dashboard preview). */
  frame?: 'page' | 'phone';
}

export { PLAY_RULES };

const JAKARTA = "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif";
const SOUND_KEY = 'qbz-sound';

/** Whether this phone has sound on for the games (customers can mute; remembered). */
export function readSoundPreference(): boolean {
  try {
    return typeof window === 'undefined' || window.localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSoundPreference(on: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked; the choice still holds for this visit.
  }
}

/** Translucent pill in the style's colours: chips, the sound button, Chances & rules. */
export function stageChipStyle(stage: StageTheme): CSSProperties {
  return { background: stage.chip, borderColor: stage.chipBorder, color: stage.text };
}

/** The style's title font, as CSS. */
export function stageTitleFont(stage: StageTheme): CSSProperties {
  return {
    fontFamily: stage.titleFont,
    fontWeight: stage.titleWeight,
    fontStyle: stage.titleItalic ? 'italic' : 'normal',
  };
}

export interface StageBackdropProps {
  appearance: CampaignAppearance;
  frame?: 'page' | 'phone';
  /** Layers between the decoration and the content (e.g. the spinning vignette). */
  behind?: ReactNode;
  /** Layers above the content (confetti, dialogs). */
  front?: ReactNode;
  /** No twinkling decoration (the new games' "Twinkling lights" turned off). */
  still?: boolean;
  children: ReactNode;
}

/** The campaign's styled background and decoration, with a centred phone-width column. */
export function StageBackdrop({
  appearance,
  frame = 'page',
  behind,
  front,
  still = false,
  children,
}: StageBackdropProps) {
  const { style, brand } = appearance;
  const stage = stageThemeFor(style, brand);
  return (
    <div
      className={cn(
        'relative isolate overflow-hidden',
        frame === 'page' ? 'min-h-dvh' : 'h-[844px] w-[390px]',
      )}
      style={{ background: stage.background, color: stage.text, fontFamily: JAKARTA }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {stageDecor(style, brand).map((item, i) => (
          <span
            key={i}
            className={cn(
              'absolute block',
              item.twinkle &&
                !still &&
                'motion-safe:animate-[qbz-twinkle_2.4s_ease-in-out_infinite]',
            )}
            style={
              {
                left: `${((item.x / 390) * 100).toFixed(2)}%`,
                top: `${((item.y / 844) * 100).toFixed(2)}%`,
                width: item.width,
                height: item.height,
                background: item.background,
                borderRadius: item.radius,
                transform: item.rotate === 0 ? undefined : `rotate(${item.rotate}deg)`,
                opacity: item.opacity,
                filter: item.filter === 'none' ? undefined : item.filter,
                boxShadow: item.shadow === 'none' ? undefined : item.shadow,
                animationDelay: `${(-((i * 0.37) % 2.4)).toFixed(2)}s`,
                '--qbz-opacity': item.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>
      {behind}
      <div
        className={cn(
          'relative mx-auto flex w-full max-w-md flex-col px-5 pt-5 pb-6',
          frame === 'page' ? 'min-h-dvh' : 'h-full',
        )}
      >
        {children}
      </div>
      {front}
    </div>
  );
}

/** Opens a ChancesSheet (falls back to the open attribute where showModal is missing). */
export function openStageSheet(sheet: RefObject<HTMLDialogElement | null>): void {
  const dialog = sheet.current;
  if (dialog === null) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

export function closeStageSheet(sheet: RefObject<HTMLDialogElement | null>): void {
  const dialog = sheet.current;
  if (dialog === null) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

/** Bottom sheet listing every slice's (or result's) chance, and the rules of the game. */
export function ChancesSheet({
  slices,
  sheet,
  rules = PLAY_RULES,
  caption = GAME_COPY['spin-win'].chancesCaption,
}: {
  slices: readonly ChanceRow[];
  sheet: RefObject<HTMLDialogElement | null>;
  rules?: string;
  caption?: string;
}) {
  const sheetTitle = useId();
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- tapping the backdrop closes the sheet; keyboard users have Escape (native dialog) and the Close button
    <dialog
      ref={sheet}
      aria-labelledby={sheetTitle}
      onClick={(event) => {
        if (event.target === event.currentTarget) closeStageSheet(sheet);
      }}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-white p-0 text-ink backdrop:bg-[rgba(5,3,15,0.55)]"
    >
      <div className="px-5 pt-[18px] pb-[26px]">
        <div className="flex items-center justify-between gap-3">
          <h2 id={sheetTitle} className="text-lg font-extrabold">
            Chances &amp; rules
          </h2>
          <button
            type="button"
            onClick={() => closeStageSheet(sheet)}
            aria-label="Close"
            className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-surface-sunken text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <table className="mt-2.5 w-full text-[15px]">
          <caption className="sr-only">{caption}</caption>
          <tbody>
            {slices.map((slice) => (
              <tr key={slice.id} className="border-b border-line last:border-0">
                <th scope="row" className="py-2 text-left font-semibold">
                  {slice.label}
                </th>
                <td className="py-2 text-right text-ink-muted tabular-nums">
                  {slice.oddsPercent.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[13px] leading-normal text-ink-muted">{rules}</p>
      </div>
    </dialog>
  );
}

/**
 * The customer's Spin & Win screen in the campaign's style: background, title, wheel,
 * Spin button, result card, celebration and Chances & rules. The page around it talks to
 * the server and passes in the phase, rotation and result.
 */
export function PlayStage({
  appearance,
  businessLine,
  title,
  slices,
  spinDurationMs,
  phase,
  rotation,
  result,
  canSpin,
  busy,
  onSpin,
  onSpinEnd,
  notice,
  children,
  footerAction,
  after,
  frame = 'page',
}: PlayStageProps) {
  const { style, effects, brand, shine } = appearance;
  const stage = stageThemeFor(style, brand);
  const wheel = wheelThemeFor(style, brand);
  const [soundOn, setSoundOn] = useState(readSoundPreference);
  const [burst, setBurst] = useState(0);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const wheelArea = useRef<HTMLDivElement>(null);
  const wheelBox = useRef<HTMLDivElement>(null);
  // Without ResizeObserver (old browsers, tests) the wheel gets a fixed size.
  const [wheelSize, setWheelSize] = useState(() =>
    typeof ResizeObserver === 'undefined' ? 320 : 0,
  );
  const confettiLayer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const sounds = useMemo(() => createCelebrationSounds(stage.sound), [stage.sound]);
  useEffect(() => () => sounds.close(), [sounds]);

  // The wheel is as big as its area allows, up to 24rem. It is measured because CSS can't
  // size by height here: the page grows with its content, so the area's height isn't fixed.
  useEffect(() => {
    const area = wheelArea.current;
    if (area === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box !== undefined) setWheelSize(Math.floor(Math.min(box.width, box.height, 384)));
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  const soundEnabled = effects.sound && soundOn;
  const spinOpen = canSpin && phase !== 'done';
  const titleFont = stageTitleFont(stage);
  const chip = stageChipStyle(stage);

  function spin() {
    // Audio may only start from a tap, so it is unlocked here.
    if (soundEnabled) sounds.unlock();
    onSpin();
  }

  function tick() {
    if (soundEnabled) sounds.tick();
    if (effects.vibration) vibrate(4);
  }

  function celebrate() {
    if (result === null) return;
    if (!result.isPrize) {
      if (soundEnabled) sounds.lose();
      return;
    }
    if (soundEnabled) sounds.win();
    if (effects.vibration) vibrate([30, 50, 30]);
    if (!effects.confetti) return;
    const box = wheelBox.current?.getBoundingClientRect();
    const layer = confettiLayer.current;
    if (box !== undefined && layer !== null) {
      const area = layer.getBoundingClientRect();
      // The dashboard preview is scaled down; confetti positions are in unscaled pixels.
      const scale = area.width > 0 ? layer.offsetWidth / area.width : 1;
      setOrigin({
        x: (box.left + box.width / 2 - area.left) * scale,
        y: (box.top + box.height / 2 - area.top) * scale,
      });
    }
    setBurst((value) => value + 1);
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    saveSoundPreference(next);
    if (next) sounds.unlock();
  }

  function openSheet() {
    openStageSheet(sheet);
  }

  const hint =
    phase === 'spinning'
      ? 'Good luck…'
      : phase === 'done'
        ? 'You have used today’s spin'
        : canSpin
          ? `Tap ${wheel.hubLabel.replace(/!$/, '')} in the middle of the wheel`
          : '';
  const announcement =
    phase === 'spinning'
      ? 'Spinning…'
      : phase === 'done' && result !== null
        ? result.isPrize
          ? `You won ${result.title}.`
          : `${result.title}. No prize this time.`
        : '';

  return (
    <StageBackdrop
      appearance={appearance}
      frame={frame}
      behind={
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-800"
          style={{
            background:
              'radial-gradient(62% 42% at 50% 40%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.62) 100%)',
            opacity: phase === 'spinning' ? 1 : 0,
          }}
        />
      }
      front={
        <>
          <div
            ref={confettiLayer}
            aria-hidden="true"
            className={cn(
              'pointer-events-none inset-0 z-10 overflow-hidden',
              frame === 'page' ? 'fixed' : 'absolute',
            )}
          >
            {effects.confetti ? (
              <Confetti
                burst={burst}
                colors={stage.confetti}
                shape={stage.confettiShape}
                originX={origin.x}
                originY={origin.y}
              />
            ) : null}
          </div>
          <ChancesSheet slices={slices} sheet={sheet} />
        </>
      }
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className="text-sm font-bold" style={{ color: stage.subtext }}>
          {businessLine}
        </p>
        {effects.sound ? (
          <button
            type="button"
            aria-pressed={soundOn}
            aria-label="Sound effects"
            onClick={toggleSound}
            className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border"
            style={chip}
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

      <h1
        className="mt-3.5 text-center leading-[1.08] text-balance"
        style={{
          ...titleFont,
          fontSize: stage.titleSize,
          textTransform: stage.titleUppercase ? 'uppercase' : 'none',
          letterSpacing: stage.titleLetterSpacing,
          backgroundImage: stage.titleGradient,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        {title}
      </h1>
      {hint === '' ? null : (
        <p className="mt-1.5 text-center text-sm font-semibold" style={{ color: stage.subtext }}>
          {hint}
        </p>
      )}
      {notice === undefined ? null : (
        <p
          className="mx-auto mt-3 rounded-2xl border px-3 py-1.5 text-center text-[13px] font-semibold"
          style={chip}
        >
          {notice}
        </p>
      )}

      <div
        ref={wheelArea}
        className="flex min-h-64 flex-1 items-center justify-center py-3"
        style={{ contain: 'size' }}
      >
        <div ref={wheelBox} style={{ width: wheelSize, height: wheelSize }}>
          <SpinWheel
            className="size-full"
            wheelStyle={style}
            {...(brand === undefined ? {} : { brandColors: brand })}
            {...(shine === undefined ? {} : { shine })}
            slices={slices}
            rotation={rotation}
            spinning={phase === 'spinning'}
            durationMs={spinDurationMs}
            onSpinEnd={() => {
              celebrate();
              onSpinEnd();
            }}
            onTick={tick}
            {...(spinOpen ? { onSpin: spin } : {})}
            spinDisabled={busy || phase === 'spinning'}
            lights={effects.lights ? 'chase' : 'static'}
            winIndex={phase === 'done' && result !== null ? result.sliceIndex : -1}
            label="Prize wheel"
          />
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="flex min-h-44 flex-none flex-col justify-end gap-3">
        {children}
        {phase === 'done' && result !== null ? (
          <div
            className="relative overflow-hidden rounded-[20px] border-[1.5px] px-5 py-[18px] text-center shadow-[0_18px_44px_rgba(0,0,0,0.38)] motion-safe:animate-[qbz-card-in_560ms_cubic-bezier(0.2,0.9,0.25,1.25)_both]"
            style={{
              background: stage.card[0],
              color: stage.card[1],
              borderColor: stage.card[2],
            }}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-[-70%] w-[55%] motion-safe:animate-[qbz-shine_1200ms_ease_350ms_both]"
              style={{
                background:
                  'linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0) 100%)',
              }}
            />
            <p className="relative text-[13px] font-extrabold tracking-[0.12em] uppercase">
              {result.isPrize ? 'You won' : 'No prize this time'}
            </p>
            <p className="relative mt-1 text-[30px] leading-[1.12]" style={titleFont}>
              {result.title}
            </p>
            {result.note === '' ? null : (
              <p className="relative mt-1.5 text-sm font-semibold">{result.note}</p>
            )}
          </div>
        ) : spinOpen ? (
          <button
            type="button"
            onClick={spin}
            disabled={busy || phase === 'spinning'}
            className="min-h-[58px] cursor-pointer rounded-2xl border-[1.5px] px-4 text-xl tracking-[0.02em] disabled:cursor-default"
            style={{
              ...titleFont,
              background: stage.cta[0],
              color: stage.cta[1],
              borderColor: stage.cta[2],
              boxShadow: stage.cta[3],
              textTransform: stage.titleUppercase ? 'uppercase' : 'none',
            }}
          >
            {phase === 'spinning' ? 'Good luck…' : busy ? 'One moment…' : 'Spin the wheel'}
          </button>
        ) : null}
        {after === undefined ? null : <div className="mt-3">{after}</div>}
        <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2">
          {canSpin && phase === 'idle' ? (
            <span className="text-sm font-bold" style={{ color: stage.subtext }}>
              1 free spin today
            </span>
          ) : null}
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
            onClick={openSheet}
            className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
            style={chip}
          >
            Chances &amp; rules
          </button>
        </div>
      </div>
    </StageBackdrop>
  );
}
