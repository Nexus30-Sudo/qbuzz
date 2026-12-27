'use client';

import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { prefersReducedMotion } from '../spin-wheel/spin-wheel';
import { ResultFaceContent } from './result-face';
import {
  createScratchGrid,
  markStroke,
  scratchedCentres,
  scratchedShare,
  type Point,
} from './scratch';
import type { ScratchTheme } from './themes';

const JAKARTA = "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif";
/** How long the cover takes to fade once enough is scratched. */
export const CLEAR_MS = 450;

export interface ScratchCardProps {
  theme: ScratchTheme;
  /** The style's title font, for the prize. */
  titleFont: CSSProperties;
  /** What is under the cover; null until the server has decided. */
  result: { isPrize: boolean; title: string } | null;
  /** No cover at all: a stored result after a reload, or once it has cleared. */
  revealed: boolean;
  /** Fade the cover away now (enough scratched, or Reveal it all), once the result is known. */
  clearing: boolean;
  /** Touches do nothing, e.g. while the campaign is not open. */
  disabled: boolean;
  /** Every touch on the cover while no result is known: the page asks the server once. */
  onScratchStart: () => void;
  /** The scratched share of the card, 0…1, as the customer scratches. */
  onProgress: (share: number) => void;
  /** The cover has faded away. */
  onCleared: () => void;
  /** Shown on the cover. */
  coverLabel?: string;
}

/** Four-point sparkle, centred on (x, y). */
function sparkle(context: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const s = size / 2;
  const w = size / 7;
  context.beginPath();
  context.moveTo(x, y - s);
  context.lineTo(x + w, y - w);
  context.lineTo(x + s, y);
  context.lineTo(x + w, y + w);
  context.lineTo(x, y + s);
  context.lineTo(x - w, y + w);
  context.lineTo(x - s, y);
  context.lineTo(x - w, y - w);
  context.closePath();
  context.fill();
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

/**
 * The scratch card: the result face under a metallic layer drawn on a canvas. The customer
 * scratches it away with a finger or the mouse; the page decides when it clears.
 */
export function ScratchCard({
  theme,
  titleFont,
  result,
  revealed,
  clearing,
  disabled,
  onScratchStart,
  onProgress,
  onCleared,
  coverLabel = 'SCRATCH HERE',
}: ScratchCardProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const context = useRef<CanvasRenderingContext2D | null>(null);
  const size = useRef({ width: 0, height: 0 });
  const grid = useRef(createScratchGrid());
  const last = useRef<Point | null>(null);
  const pointer = useRef<number | null>(null);
  const reported = useRef(0);
  const cleared = useRef(false);

  const brush = () => Math.max(16, size.current.width * 0.075);

  const scratchLine = useCallback((from: Point, to: Point) => {
    const { width, height } = size.current;
    const radius = Math.max(16, width * 0.075);
    const draw = context.current;
    if (draw !== null) {
      draw.globalCompositeOperation = 'destination-out';
      draw.lineCap = 'round';
      draw.lineJoin = 'round';
      draw.lineWidth = radius * 2;
      draw.beginPath();
      draw.moveTo(from.x, from.y);
      // A zero-length line draws nothing; nudge it so a tap clears a round spot.
      draw.lineTo(to.x + 0.01, to.y);
      draw.stroke();
      draw.globalCompositeOperation = 'source-over';
    }
    markStroke(grid.current, width, height, from, to, radius);
  }, []);

  const paint = useCallback(() => {
    const element = canvas.current;
    if (element === null) return;
    const box = element.getBoundingClientRect();
    // offsetWidth ignores CSS transforms (the dashboard's scaled phone preview).
    const width = element.offsetWidth || box.width;
    const height = element.offsetHeight || box.height;
    if (width === 0 || height === 0) return;
    size.current = { width, height };
    const ratio = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2);
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    let draw: CanvasRenderingContext2D | null = null;
    try {
      draw = element.getContext('2d');
    } catch {
      draw = null;
    }
    context.current = draw;
    if (draw === null) return;
    draw.setTransform(ratio, 0, 0, ratio, 0, 0);
    const foil = draw.createLinearGradient(0, 0, width, height);
    theme.foil.forEach((stop, index) => foil.addColorStop(index / (theme.foil.length - 1), stop));
    draw.fillStyle = foil;
    draw.fillRect(0, 0, width, height);
    draw.fillStyle = theme.pattern;
    for (let y = 15; y < height; y += 30) {
      for (let x = 15; x < width; x += 30) sparkle(draw, x, y, 16);
    }
    const pillWidth = Math.min(width * 0.52, 190);
    const pillHeight = 38;
    roundedRect(draw, (width - pillWidth) / 2, height * 0.11, pillWidth, pillHeight, 19);
    draw.fillStyle = theme.label[0];
    draw.fill();
    draw.fillStyle = theme.label[1];
    draw.font = `800 14px ${JAKARTA}`;
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    if ('letterSpacing' in draw) (draw as { letterSpacing: string }).letterSpacing = '2.4px';
    draw.fillText(coverLabel, width / 2, height * 0.11 + pillHeight / 2 + 1);
    // After a resize, scratch the cells that were already scratched.
    const radius = brush();
    for (const centre of scratchedCentres(grid.current, width, height)) {
      scratchLine(centre, { x: centre.x + radius * 0.2, y: centre.y });
    }
  }, [theme, coverLabel, scratchLine]);

  useEffect(() => {
    if (revealed) return;
    paint();
    const element = canvas.current;
    if (element === null) return;
    // Fonts may arrive after the first paint; the label is drawn again with them.
    void (typeof document !== 'undefined' && 'fonts' in document
      ? document.fonts.ready.then(() => paint())
      : undefined);
    if (typeof ResizeObserver === 'undefined') return;
    let width = element.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (element.offsetWidth !== width) {
        width = element.offsetWidth;
        paint();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [paint, revealed]);

  // Fade out, then tell the page. With reduced motion the cover simply goes.
  useEffect(() => {
    if (!clearing || revealed || cleared.current) return;
    const done = () => {
      if (cleared.current) return;
      cleared.current = true;
      onCleared();
    };
    if (prefersReducedMotion()) {
      done();
      return;
    }
    const timer = setTimeout(done, CLEAR_MS + 150);
    return () => clearTimeout(timer);
  }, [clearing, revealed, onCleared]);

  function at(event: PointerEvent<HTMLCanvasElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    const scaleX = box.width > 0 ? size.current.width / box.width : 1;
    const scaleY = box.height > 0 ? size.current.height / box.height : 1;
    return { x: (event.clientX - box.left) * scaleX, y: (event.clientY - box.top) * scaleY };
  }

  function report(force = false) {
    const now = Date.now();
    if (!force && now - reported.current < 90) return;
    reported.current = now;
    onProgress(scratchedShare(grid.current));
  }

  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled || clearing) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is a nicety; scratching still works without it.
    }
    pointer.current = event.pointerId;
    const point = at(event);
    last.current = point;
    scratchLine(point, point);
    if (result === null) onScratchStart();
    report();
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId || last.current === null) return;
    const point = at(event);
    scratchLine(last.current, point);
    last.current = point;
    report();
  }

  function up(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    last.current = null;
    report(true);
  }

  return (
    <div
      className="relative mx-auto aspect-[342/252] w-full max-w-[342px] rounded-[26px] p-1.5 transition-shadow duration-500"
      style={{
        background: theme.frame,
        boxShadow:
          revealed && result?.isPrize === true
            ? `0 24px 48px rgba(0,0,0,0.45), 0 0 60px ${theme.glow}`
            : '0 24px 48px rgba(0,0,0,0.45)',
      }}
    >
      <div className="relative size-full overflow-hidden rounded-[20px]">
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-center"
          style={{ background: theme.surface, color: theme.text }}
        >
          {result === null ? null : (
            <ResultFaceContent face={theme} titleFont={titleFont} result={result} />
          )}
        </div>
        {revealed ? null : (
          <canvas
            ref={canvas}
            aria-hidden="true"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="absolute inset-0 block size-full touch-none select-none"
            style={{
              opacity: clearing ? 0 : 1,
              transition: `opacity ${CLEAR_MS}ms ease`,
              cursor: disabled ? 'default' : 'pointer',
            }}
          />
        )}
      </div>
    </div>
  );
}
