'use client';

import { useEffect, useRef } from 'react';
import { cn } from '../cn';
import { labelColor, labelPlacement, slicePath, type WheelSlice } from './geometry';

export interface SpinWheelProps {
  slices: readonly WheelSlice[];
  /** Current rotation in degrees (clockwise). Change it to spin. */
  rotation: number;
  /** True while a spin animation is running. */
  spinning: boolean;
  durationMs: number;
  /** Called when the wheel stops (immediately when the user prefers reduced motion). */
  onSpinEnd?: () => void;
  /** Accessible name, e.g. "Prize wheel". The slice names are added automatically. */
  label: string;
  className?: string;
}

const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 96;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * The Spin & Win wheel. It only animates to the rotation it is given: the page asks the server
 * for the outcome first and then turns the wheel to that slice, so the animation never decides.
 */
export function SpinWheel({
  slices,
  rotation,
  spinning,
  durationMs,
  onSpinEnd,
  label,
  className,
}: SpinWheelProps) {
  const onSpinEndRef = useRef(onSpinEnd);
  useEffect(() => {
    onSpinEndRef.current = onSpinEnd;
  }, [onSpinEnd]);

  // With reduced motion there is no transition (so no transitionend): finish right away.
  useEffect(() => {
    if (!spinning || !prefersReducedMotion()) return;
    const timer = setTimeout(() => onSpinEndRef.current?.(), 0);
    return () => clearTimeout(timer);
  }, [spinning, rotation]);

  const names = slices.map((slice) => slice.label).join(', ');
  return (
    <div
      role="img"
      aria-label={`${label}: ${names}`}
      className={cn('relative mx-auto aspect-square w-full max-w-sm select-none', className)}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full drop-shadow-lg" aria-hidden="true">
        <circle cx={CENTER} cy={CENTER} r={CENTER - 1} fill="var(--qb-violet-900)" />
        <g
          data-testid="wheel-rotor"
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget && spinning) onSpinEndRef.current?.();
          }}
          className="motion-reduce:transition-none"
          style={{
            transform: `rotate(${rotation}deg)`,
            transformOrigin: '50% 50%',
            transformBox: 'view-box',
            transition: spinning
              ? `transform ${durationMs}ms cubic-bezier(0.12, 0.8, 0.18, 1)`
              : 'none',
          }}
        >
          {slices.map((slice, index) => {
            const place = labelPlacement(index, slices.length, RADIUS, CENTER);
            return (
              <g key={slice.id}>
                <path
                  d={slicePath(index, slices.length, RADIUS, CENTER)}
                  fill={slice.color}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
                <text
                  x={place.x}
                  y={place.y}
                  transform={`rotate(${place.rotate} ${place.x} ${place.y})`}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={labelColor(slice.color)}
                  fontSize={slices.length > 8 ? 8 : 10}
                  fontWeight={700}
                >
                  {slice.label.length > 14 ? `${slice.label.slice(0, 13)}…` : slice.label}
                </text>
              </g>
            );
          })}
        </g>
        <circle cx={CENTER} cy={CENTER} r={15} fill="#ffffff" />
        <circle cx={CENTER} cy={CENTER} r={10} fill="var(--qb-honey-500)" />
        <path
          d={`M ${CENTER - 10} 2 L ${CENTER + 10} 2 L ${CENTER} 22 Z`}
          fill="var(--qb-honey-500)"
          stroke="#ffffff"
          strokeWidth={2}
        />
      </svg>
    </div>
  );
}
