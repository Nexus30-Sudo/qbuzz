'use client';

import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './spin-wheel';
import type { ConfettiShape, StageTheme } from './themes';

interface Piece {
  color: string;
  width: number;
  height: number;
  radius: string;
  glow: string;
  burstX: number;
  burstY: number;
  fallX: number;
  fallY: number;
  spin0: number;
  spin1: number;
  burstMs: number;
  fallMs: number;
  delayMs: number;
}

/** Deterministic pseudo-random numbers (mulberry32), so a burst can be reproduced in tests. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIZES: Record<ConfettiShape, [number, number]> = {
  ribbon: [6, 15],
  petal: [10, 15],
  star: [7, 7],
  flake: [5, 5],
};

function makePieces(colors: readonly string[], shape: ConfettiShape, seed: number): Piece[] {
  const random = seededRandom(seed);
  const [width, height] = SIZES[shape];
  return Array.from({ length: 64 }, (_, i) => {
    const direction = random() * Math.PI * 2;
    const distance = 70 + random() * 180;
    const color = colors[i % colors.length] ?? '#ffffff';
    return {
      color,
      width,
      height,
      radius:
        shape === 'petal'
          ? '50% 50% 50% 50% / 65% 65% 35% 35%'
          : shape === 'ribbon'
            ? '2px'
            : '50%',
      glow: shape === 'star' ? `0 0 10px 2px ${color}` : 'none',
      burstX: Math.cos(direction) * distance,
      burstY: Math.sin(direction) * distance * 0.85 - 90,
      fallX: (random() - 0.5) * 140,
      fallY: 520 + random() * 300,
      spin0: random() * 360,
      spin1: random() * 900 - 450,
      burstMs: Math.round(420 + random() * 320),
      fallMs: Math.round(1900 + random() * 1400),
      delayMs: Math.round(random() * 120),
    };
  });
}

export interface ConfettiProps {
  /** Increase to fire a burst; 0 shows nothing. */
  burst: number;
  colors: readonly string[];
  shape: ConfettiShape;
  /** Burst origin from the top-left of the nearest positioned parent (px number or CSS length). */
  originX?: number | string;
  originY?: number | string;
}

/** A burst from the wheel that then falls away. Nothing at all for people who prefer reduced motion. */
export function Confetti({
  burst,
  colors,
  shape,
  originX = '50%',
  originY = '50%',
}: ConfettiProps) {
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [stage, setStage] = useState<'spawn' | 'burst' | 'fall'>('spawn');
  // Only a new burst fires; a change of colours or shape alone does not.
  const look = useRef({ colors, shape });
  useEffect(() => {
    look.current = { colors, shape };
  }, [colors, shape]);
  useEffect(() => {
    if (burst === 0 || prefersReducedMotion()) return;
    const timers = [
      setTimeout(() => {
        setPieces(makePieces(look.current.colors, look.current.shape, burst * 7919));
        setStage('spawn');
      }, 0),
      setTimeout(() => setStage('burst'), 40),
      setTimeout(() => setStage('fall'), 820),
      setTimeout(() => setPieces([]), 4600),
    ];
    return () => timers.forEach(clearTimeout);
  }, [burst]);

  if (pieces.length === 0) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="confetti"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {pieces.map((piece, i) => {
        const x =
          stage === 'spawn' ? 0 : stage === 'burst' ? piece.burstX : piece.burstX + piece.fallX;
        const y =
          stage === 'spawn' ? 0 : stage === 'burst' ? piece.burstY : piece.burstY + piece.fallY;
        const turn = stage === 'fall' ? piece.spin0 + piece.spin1 : piece.spin0;
        return (
          <span
            key={i}
            className="absolute block"
            style={{
              left: originX,
              top: originY,
              width: piece.width,
              height: piece.height,
              marginLeft: -piece.width / 2,
              marginTop: -piece.height / 2,
              background: piece.color,
              borderRadius: piece.radius,
              boxShadow: piece.glow,
              opacity: stage === 'fall' ? 0.9 : 1,
              transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${stage === 'spawn' ? 0.2 : 1})`,
              transition:
                stage === 'burst'
                  ? `transform ${piece.burstMs}ms cubic-bezier(0.15, 0.8, 0.3, 1) ${piece.delayMs}ms`
                  : stage === 'fall'
                    ? `transform ${piece.fallMs}ms cubic-bezier(0.45, 0.05, 0.8, 0.6), opacity 600ms ease ${piece.fallMs - 500}ms`
                    : 'none',
            }}
          />
        );
      })}
    </div>
  );
}

type AudioContextClass = typeof AudioContext;

/** Ticks and fanfares synthesised with Web Audio (no files to download). Starts on the first tap. */
export function createCelebrationSounds(sound: StageTheme['sound']) {
  let context: AudioContext | null | undefined;
  const audio = (): AudioContext | null => {
    if (context === undefined) {
      const holder = window as unknown as {
        AudioContext?: AudioContextClass;
        webkitAudioContext?: AudioContextClass;
      };
      const Klass = holder.AudioContext ?? holder.webkitAudioContext;
      context = Klass === undefined ? null : new Klass();
    }
    if (context?.state === 'suspended') void context.resume();
    return context;
  };
  const blip = (
    frequency: number,
    seconds: number,
    wave: OscillatorType,
    volume: number,
    delay = 0,
  ) => {
    const ctx = audio();
    if (ctx === null) return;
    const at = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, at);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.02);
  };
  return {
    unlock: () => void audio(),
    tick: () => blip(sound.tick + Math.random() * 120, 0.03, sound.wave, 0.035),
    win: () => sound.win.forEach((note, i) => blip(note, 0.34, 'triangle', 0.09, i * 0.11)),
    lose: () => [392, 311].forEach((note, i) => blip(note, 0.3, 'sine', 0.07, i * 0.17)),
    close: () => {
      void context?.close();
      context = undefined;
    },
  };
}

/** Short haptic feedback where the phone and browser allow it. */
export function vibrate(pattern: number | number[]): void {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // Some browsers refuse vibration outside a user gesture; it is only a nicety.
  }
}
