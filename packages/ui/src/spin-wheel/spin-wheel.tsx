'use client';

import type { BrandColors, WheelShine, WheelStyle } from '@qbuzz/contracts';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '../cn';
import { contrastRatio, luminance, mixHex, readableOn } from './color';
import { circlePath, pointAt, wedgePath } from './geometry';
import { wheelThemeFor, withShine, type BulbKind, type WheelTheme } from './themes';

export interface WheelSlice {
  id: string;
  label: string;
}

export interface SpinWheelProps {
  /** One of the approved styles. */
  wheelStyle?: WheelStyle;
  /** The business's colours, for the brand style. */
  brandColors?: BrandColors;
  /** How shiny the wheel looks (default glossy, as designed). */
  shine?: WheelShine;
  slices: readonly WheelSlice[];
  /** Current rotation in degrees (clockwise). Change it, with spinning, to spin. */
  rotation: number;
  spinning: boolean;
  durationMs: number;
  /** Called when the wheel stops (immediately when the user prefers reduced motion). */
  onSpinEnd?: () => void;
  /** Called each time the pointer passes a slice edge while spinning (for sound or vibration). */
  onTick?: () => void;
  /** Makes the centre of the wheel a Spin button. */
  onSpin?: () => void;
  spinDisabled?: boolean;
  /** chase: running lights; static: all lit; off: all dim. */
  lights?: 'chase' | 'static' | 'off';
  /** Highlights a slice once the wheel has stopped. */
  winIndex?: number;
  /** Accessible name, e.g. "Prize wheel". The slice names are added automatically. */
  label: string;
  /** Sizing classes; they replace the default (full width up to 24rem, centred). */
  className?: string;
}

/** The wheel decelerates with this curve; the ticking pointer follows the same curve. */
export const SPIN_EASING = 'cubic-bezier(0.12, 0.8, 0.18, 1)';
const R = 178;

function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const x = (t: number) => ((ax * t + bx) * t + cx) * t;
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  const y = (t: number) => ((ay * t + by) * t + cy) * t;
  return (progress: number) => {
    let t = progress;
    for (let i = 0; i < 8; i += 1) {
      const error = x(t) - progress;
      const slope = dx(t);
      if (Math.abs(error) < 1e-5 || slope === 0) break;
      t -= error / slope;
    }
    return y(Math.min(1, Math.max(0, t)));
  };
}
const EASE = cubicBezier(0.12, 0.8, 0.18, 1);

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** A style's slice colours, with its closing colour (if any) last. */
function slicePalette(theme: WheelTheme): readonly (readonly [string, string])[] {
  return theme.closingSlice === undefined ? theme.slices : [...theme.slices, theme.closingSlice];
}

/**
 * Which colour slice `index` of `count` gets: the style's colours in turn, except that the last
 * slice never repeats the colour of the first slice beside it.
 */
export function sliceColorIndex(theme: WheelTheme, index: number, count: number): number {
  const colors = theme.slices.length;
  if (count > 1 && index === count - 1 && count % colors === 1) {
    if (theme.closingSlice !== undefined) return colors;
    if (colors >= 3) return 1;
  }
  return index % colors;
}

/** Label colour for slice colour `k`, readable (4.5:1) where the label sits on the gradient. */
export function sliceLabelColor(theme: WheelTheme, k: number): string {
  const palette = slicePalette(theme);
  const [light, dark] = palette[k % palette.length] ?? ['#ffffff', '#ffffff'];
  let background = mixHex(light, dark, 0.59);
  if (theme.sliceOpacity !== undefined)
    background = mixHex(background, theme.rim[1], 1 - theme.sliceOpacity);
  const preferred =
    k === theme.slices.length && theme.closingLabel !== undefined
      ? theme.closingLabel
      : theme.labels[k % theme.labels.length];
  return readableOn(background, preferred);
}

/** The winning slice's brightest highlight (it flashes, then settles at 0.16). */
const WIN_HIGHLIGHT = 0.34;

/**
 * A thin outline for a light label, in a deep shade of its slice, when the wheel's shine (and, on
 * the winning slice, its highlight) could wash the background out below 4.5:1. Measured against
 * the outline, the label then stays readable anywhere on the wheel. Dark labels only gain contrast
 * as the background lightens, so they never need one. With no shine, only a winning label can.
 */
export function labelOutline(theme: WheelTheme, k: number, winning = false): string | undefined {
  const label = sliceLabelColor(theme, k);
  if (luminance(label) < 0.4) return undefined;
  const palette = slicePalette(theme);
  const [light, dark] = palette[k % palette.length] ?? ['#000000', '#000000'];
  let background = mixHex(light, dark, 0.59);
  if (theme.sliceOpacity !== undefined)
    background = mixHex(background, theme.rim[1], 1 - theme.sliceOpacity);
  const highlight = winning ? WIN_HIGHLIGHT : 0;
  const washed = mixHex(background, '#ffffff', 1 - (1 - highlight) * (1 - theme.gloss));
  if (contrastRatio(label, washed) >= 4.5) return undefined;
  let outline = dark;
  for (
    let step = 1;
    step <= 20 && contrastRatio(label, mixHex(outline, '#ffffff', theme.gloss)) < 4.5;
    step += 1
  )
    outline = mixHex(dark, '#000000', step * 0.05);
  return outline;
}

/** A flat colour for slice `index` of `count`, for lists and legends shown next to the wheel. */
export function sliceSwatch(theme: WheelTheme, index: number, count: number): string {
  const palette = slicePalette(theme);
  const [light, dark] = palette[sliceColorIndex(theme, index, count)] ?? ['#e2dfec', '#e2dfec'];
  return mixHex(light, dark, 0.5);
}

function bulbPath(kind: BulbKind, x: number, y: number, i: number): string {
  const f = (n: number) => Math.round(n * 100) / 100;
  if (kind === 'star')
    return `M ${x} ${f(y - 8)} L ${f(x + 1.8)} ${f(y - 1.8)} L ${f(x + 8)} ${y} L ${f(x + 1.8)} ${f(y + 1.8)} L ${x} ${f(y + 8)} L ${f(x - 1.8)} ${f(y + 1.8)} L ${f(x - 8)} ${y} L ${f(x - 1.8)} ${f(y - 1.8)} Z`;
  if (kind === 'diamond')
    return `M ${x} ${f(y - 6)} L ${f(x + 5)} ${y} L ${x} ${f(y + 6)} L ${f(x - 5)} ${y} Z`;
  if (kind === 'marigold') return circlePath(x, y, i % 2 ? 8 : 9.5);
  return circlePath(x, y, kind === 'stud' ? 7 : 6.5);
}

interface Part {
  d: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  glow?: boolean;
}

function pointerParts(theme: WheelTheme, fill: string): Part[] {
  const stroke = theme.pointerStroke;
  switch (theme.pointer) {
    case 'arrow':
      return [
        { d: 'M 164 0 L 216 -25 Q 224 0 216 25 Z', fill, stroke, strokeWidth: 2 },
        { d: 'M 178 -3 L 211 -18 L 214 -7 Z', fill: '#ffffff', opacity: 0.55 },
      ];
    case 'pin':
      return [
        {
          d: 'M 0 -166 C -10 -184 -24 -194 -24 -210 A 24 24 0 1 1 24 -210 C 24 -194 10 -184 0 -166 Z',
          fill,
          stroke,
          strokeWidth: 2,
        },
        { d: circlePath(0, -210, 8), fill: '#2b2560' },
      ];
    case 'flame':
      return [
        {
          d: 'M 0 -164 C -16 -184 -21 -198 -15 -212 C -10 -224 0 -232 0 -232 C 0 -232 10 -224 15 -212 C 21 -198 16 -184 0 -164 Z',
          fill,
          stroke,
          strokeWidth: 2,
        },
        { d: 'M 0 -180 C -7 -191 -7 -203 0 -214 C 7 -203 7 -191 0 -180 Z', fill: '#fff6d2' },
      ];
    case 'crystal':
      return [
        {
          d: 'M 0 -164 L 18 -202 L 0 -234 L -18 -202 Z',
          fill: theme.glow,
          opacity: 0.8,
          glow: true,
        },
        { d: 'M 0 -164 L 18 -202 L 0 -234 L -18 -202 Z', fill, stroke, strokeWidth: 1.5 },
        { d: 'M 0 -170 L 0 -228 L -12 -202 Z', fill: '#ffffff', opacity: 0.45 },
      ];
    case 'needle':
      return [
        { d: 'M 0 -168 L 7 -212 L -7 -212 Z', fill, stroke, strokeWidth: 1 },
        { d: circlePath(0, -216, 10), fill, stroke, strokeWidth: 1 },
        { d: circlePath(0, -216, 3.5), fill: '#0b0b0d' },
      ];
    default:
      return [{ d: 'M 0 -166 L 22 -214 Q 0 -224 -22 -214 Z', fill, stroke, strokeWidth: 3 }];
  }
}

/**
 * The Spin & Win wheel in one of six styles. It only turns to the rotation it is given: the page
 * asks the server for the outcome first and then turns the wheel to that slice.
 */
export function SpinWheel({
  wheelStyle = 'classic',
  brandColors,
  shine = 'glossy',
  slices,
  rotation,
  spinning,
  durationMs,
  onSpinEnd,
  onTick,
  onSpin,
  spinDisabled = false,
  lights = 'static',
  winIndex = -1,
  label,
  className,
}: SpinWheelProps) {
  const theme = withShine(wheelThemeFor(wheelStyle, brandColors), shine);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [phase, setPhase] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [flash, setFlash] = useState(false);
  const onSpinEndRef = useRef(onSpinEnd);
  const onTickRef = useRef(onTick);
  const fromRef = useRef(rotation);
  useEffect(() => {
    onSpinEndRef.current = onSpinEnd;
    onTickRef.current = onTick;
  }, [onSpinEnd, onTick]);

  // onSpinEnd fires exactly once per spin, whichever comes first: transitionend, the
  // reduced-motion shortcut or the fallback timer (a hidden tab may never fire transitionend).
  const endedRef = useRef(true);
  const finish = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    onSpinEndRef.current?.();
  }, []);
  useEffect(() => {
    if (spinning) endedRef.current = false;
  }, [spinning, rotation]);

  // With reduced motion the wheel jumps straight to its slice: finish right away.
  useEffect(() => {
    if (!spinning || !prefersReducedMotion()) return;
    const timer = setTimeout(finish, 0);
    return () => clearTimeout(timer);
  }, [spinning, rotation, finish]);

  // Lights run around the rim: faster while spinning, flashing for a few seconds after landing.
  useEffect(() => {
    if (winIndex < 0 || spinning) return;
    const on = setTimeout(() => setFlash(true), 0);
    const off = setTimeout(() => setFlash(false), 3200);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [winIndex, spinning]);
  useEffect(() => {
    if (lights !== 'chase' || prefersReducedMotion()) return;
    const id = setInterval(() => setPhase((value) => value + 1), spinning ? 70 : flash ? 170 : 420);
    return () => clearInterval(id);
  }, [lights, spinning, flash]);

  // The pointer flicks each time a slice edge passes it, following the wheel's own easing.
  useEffect(() => {
    if (!spinning || prefersReducedMotion()) {
      fromRef.current = rotation;
      return;
    }
    const from = fromRef.current;
    const to = rotation;
    const angle = 360 / slices.length;
    const started = performance.now();
    let last = Math.floor((from - theme.pointerAngle) / angle);
    let lastTick = 0;
    let frame = 0;
    let release: ReturnType<typeof setTimeout> | undefined;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / durationMs);
      const segment = Math.floor(
        (from + (to - from) * EASE(progress) - theme.pointerAngle) / angle,
      );
      if (segment !== last) {
        last = segment;
        if (now - lastTick > 40) {
          lastTick = now;
          setTilt(-15);
          clearTimeout(release);
          release = setTimeout(() => setTilt(0), 55);
          onTickRef.current?.();
        }
      }
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const fallback = setTimeout(finish, durationMs + 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
      clearTimeout(release);
      setTimeout(() => setTilt(0), 0);
      fromRef.current = to;
    };
  }, [spinning, rotation, durationMs, slices.length, theme.pointerAngle, finish]);

  const count = slices.length;
  const angle = 360 / count;
  const reduced = prefersReducedMotion();
  const ids = {
    rim: `${uid}rim`,
    gloss: `${uid}gloss`,
    hub: `${uid}hub`,
    pointer: `${uid}ptr`,
    glow: `${uid}glow`,
  };
  const gradient = (k: number) => `${uid}c${k}`;
  const showWin = winIndex >= 0 && !spinning;
  const names = slices.map((slice) => slice.label).join(', ');
  const hubFontSize = `${(theme.hubLabel.length > 4 ? 19 : 21) / 4.48}cqw`;
  const hubStyle = {
    color: theme.hubText,
    fontFamily: theme.font,
    fontWeight: theme.fontWeight,
    fontStyle: theme.italic === true ? 'italic' : 'normal',
    fontSize: hubFontSize,
  } as const;

  return (
    <div
      className={cn('relative aspect-square select-none', className ?? 'mx-auto w-full max-w-sm')}
      style={{ containerType: 'inline-size' }}
    >
      <div role="img" aria-label={`${label}: ${names}`} className="size-full">
        <svg viewBox="-224 -224 448 448" className="size-full overflow-visible" aria-hidden="true">
          <defs>
            {slicePalette(theme).map(([light, dark], k) => (
              <radialGradient
                key={k}
                id={gradient(k)}
                cx="0"
                cy="0"
                r={R}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0.12" stopColor={light} />
                <stop offset="1" stopColor={dark} />
              </radialGradient>
            ))}
            <linearGradient id={ids.rim} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={theme.rim[0]} />
              <stop offset="1" stopColor={theme.rim[1]} />
            </linearGradient>
            <radialGradient
              id={ids.gloss}
              cx="-70"
              cy="-100"
              r="240"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor="#ffffff" stopOpacity={theme.gloss} />
              <stop offset="0.62" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={ids.hub} cx="-14" cy="-18" r="64" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={theme.hub[0]} />
              <stop offset="1" stopColor={theme.hub[1]} />
            </radialGradient>
            <linearGradient id={ids.pointer} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={theme.pointerFill[0]} />
              <stop offset="1" stopColor={theme.pointerFill[1]} />
            </linearGradient>
            <filter id={ids.glow} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>

          <circle
            r="216"
            fill="#000000"
            opacity="0.28"
            filter={`url(#${ids.glow})`}
            transform="translate(0 10)"
          />
          <circle r="214" fill={`url(#${ids.rim})`} />

          <g
            data-testid="wheel-rotor"
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && spinning) finish();
            }}
            className="motion-reduce:transition-none"
            style={{
              transform: `rotate(${rotation}deg)`,
              transformBox: 'fill-box',
              transformOrigin: '50% 50%',
              transition: spinning ? `transform ${durationMs}ms ${SPIN_EASING}` : 'none',
            }}
          >
            {slices.map((slice, index) => (
              <path
                key={slice.id}
                d={wedgePath(index, count, R)}
                fill={`url(#${gradient(sliceColorIndex(theme, index, count))})`}
                fillOpacity={theme.sliceOpacity ?? 1}
                stroke={theme.separator}
                strokeWidth={theme.separatorWidth}
              />
            ))}
            {showWin ? (
              <path
                d={wedgePath(winIndex, count, R - 3)}
                fill="#ffffff"
                fillOpacity={flash && phase % 2 === 0 ? 0.34 : 0.16}
                stroke={theme.glow}
                strokeWidth="5"
                strokeLinejoin="round"
              />
            ) : null}
            {slices.map((slice, index) => {
              const text = theme.uppercase ? slice.label.toUpperCase() : slice.label;
              const size = Math.min(
                theme.fontSize,
                Math.floor(112 / (Math.max(text.length, 1) * theme.charWidth)),
              );
              const middle = (index + 0.5) * angle;
              const [x, y] = pointAt(middle, 114);
              const colorIndex = sliceColorIndex(theme, index, count);
              const outline = labelOutline(theme, colorIndex, showWin && index === winIndex);
              return (
                <text
                  key={slice.id}
                  x={x}
                  y={y}
                  transform={`rotate(${middle - 90} ${x} ${y})`}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={sliceLabelColor(theme, colorIndex)}
                  {...(outline === undefined
                    ? {}
                    : {
                        stroke: outline,
                        strokeWidth: Math.max(2, size * 0.16),
                        strokeLinejoin: 'round' as const,
                        paintOrder: 'stroke',
                      })}
                  fontFamily={theme.font}
                  fontSize={size}
                  fontWeight={theme.fontWeight}
                  fontStyle={theme.italic === true ? 'italic' : 'normal'}
                  letterSpacing={theme.letterSpacing}
                >
                  {text.length > 16 ? `${text.slice(0, 15)}…` : text}
                </text>
              );
            })}
          </g>

          <circle r={R} fill={`url(#${ids.gloss})`} />
          <circle r="176" fill="none" stroke="#000000" strokeOpacity="0.28" strokeWidth="6" />
          {theme.rings.map((ring, k) => (
            <circle
              key={k}
              r={ring.r}
              fill="none"
              stroke={ring.stroke}
              strokeWidth={ring.width}
              strokeOpacity={ring.opacity ?? 1}
              filter={ring.glow === true ? `url(#${ids.glow})` : undefined}
            />
          ))}

          {Array.from({ length: theme.bulbs }, (_, i) => {
            const on =
              lights === 'off'
                ? false
                : lights === 'static' || reduced
                  ? true
                  : flash
                    ? (i + phase) % 2 === 0
                    : (i + phase) % 3 !== 0;
            const [x, y] = pointAt((i * 360) / theme.bulbs, 197);
            const fill =
              theme.bulb === 'marigold' && i % 2 ? '#ffc107' : on ? theme.bulbOn : theme.bulbOff;
            const solid =
              theme.bulb === 'bulb' || theme.bulb === 'stud' || theme.bulb === 'marigold';
            return (
              <g key={i}>
                <path
                  d={circlePath(x, y, theme.bulb === 'star' ? 9 : 12)}
                  fill={theme.glow}
                  opacity={on ? (theme.bulb === 'stud' ? 0.35 : 0.75) : 0}
                  filter={`url(#${ids.glow})`}
                />
                <path
                  d={bulbPath(theme.bulb, x, y, i)}
                  fill={fill}
                  stroke={
                    theme.bulb === 'bulb' || theme.bulb === 'stud' ? 'rgba(0,0,0,0.25)' : 'none'
                  }
                  strokeWidth="1"
                />
                {solid ? (
                  <path
                    d={circlePath(x - 2, y - 2.2, 2.1)}
                    fill="#ffffff"
                    opacity={on ? 0.85 : 0.3}
                  />
                ) : null}
              </g>
            );
          })}

          <circle
            r="52"
            fill="#000000"
            opacity="0.3"
            filter={`url(#${ids.glow})`}
            transform="translate(0 4)"
          />
          <circle r="50" fill={theme.hubRing} />
          <circle r="43" fill={`url(#${ids.hub})`} />
          <ellipse cx="-6" cy="-20" rx="26" ry="13" fill="#ffffff" opacity="0.32" />

          <g
            style={{
              transform: `rotate(${tilt}deg)`,
              transformBox: 'fill-box',
              transformOrigin: theme.pointerPivot,
              transition: 'transform 90ms ease-out',
            }}
          >
            {pointerParts(theme, `url(#${ids.pointer})`).map((part, k) => (
              <path
                key={k}
                d={part.d}
                fill={part.fill}
                stroke={part.stroke ?? 'none'}
                strokeWidth={part.strokeWidth ?? 0}
                opacity={part.opacity ?? 1}
                filter={part.glow === true ? `url(#${ids.glow})` : undefined}
                strokeLinejoin="round"
              />
            ))}
          </g>
        </svg>
      </div>

      {onSpin ? (
        <button
          type="button"
          onClick={onSpin}
          disabled={spinDisabled}
          aria-label="Spin the wheel"
          className="absolute top-1/2 left-1/2 flex aspect-square w-[22.3%] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full tracking-wide focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default"
          style={hubStyle}
        >
          {theme.hubLabel}
        </button>
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 flex aspect-square w-[22.3%] -translate-x-1/2 -translate-y-1/2 items-center justify-center tracking-wide"
          style={hubStyle}
        >
          {theme.hubLabel}
        </span>
      )}
    </div>
  );
}
