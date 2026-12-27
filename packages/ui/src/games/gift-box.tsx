import { useId, type CSSProperties } from 'react';
import type { BoxPalette } from './themes';

function Gradients({ id, palette }: { id: string; palette: BoxPalette }) {
  return (
    <defs>
      <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={palette.body[0]} />
        <stop offset="1" stopColor={palette.body[1]} />
      </linearGradient>
      <linearGradient id={`${id}-lid`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={palette.lid[0]} />
        <stop offset="1" stopColor={palette.lid[1]} />
      </linearGradient>
      <linearGradient id={`${id}-ribbon`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={palette.ribbon[0]} />
        <stop offset="0.5" stopColor={palette.ribbon[1]} />
        <stop offset="1" stopColor={palette.ribbon[2]} />
      </linearGradient>
    </defs>
  );
}

/** A closed gift box with its bow (decorative: the button around it carries the label). */
export function GiftBox({
  palette,
  className,
  style,
}: {
  palette: BoxPalette;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 140 140" aria-hidden="true" className={className} style={style}>
      <Gradients id={id} palette={palette} />
      <ellipse cx="70" cy="129" rx="46" ry="7" fill="#000000" opacity="0.35" />
      <rect x="22" y="62" width="96" height="64" rx="7" fill={`url(#${id}-body)`} />
      <rect x="62" y="62" width="16" height="64" fill={`url(#${id}-ribbon)`} />
      <rect x="14" y="46" width="112" height="22" rx="6" fill={`url(#${id}-lid)`} />
      <rect x="62" y="46" width="16" height="22" fill={`url(#${id}-ribbon)`} />
      <path d="M70 46 C 54 22, 32 28, 42 43 C 47 49, 60 48, 70 46 Z" fill={`url(#${id}-ribbon)`} />
      <path d="M70 46 C 86 22, 108 28, 98 43 C 93 49, 80 48, 70 46 Z" fill={`url(#${id}-ribbon)`} />
      <circle cx="70" cy="45" r="6.5" fill={palette.knot} />
      <rect x="18" y="49" width="104" height="4" rx="2" fill="#ffffff" opacity="0.3" />
    </svg>
  );
}

/** The opened box: its body, open at the top (decorative). */
export function OpenBoxBody({ palette, className }: { palette: BoxPalette; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 210 124" aria-hidden="true" className={className}>
      <Gradients id={id} palette={palette} />
      <ellipse cx="105" cy="116" rx="98" ry="8" fill="#000000" opacity="0.35" />
      <rect x="8" y="4" width="194" height="108" rx="10" fill={`url(#${id}-body)`} />
      <rect x="8" y="4" width="194" height="14" rx="6" fill="#000000" opacity="0.35" />
      <rect x="94" y="4" width="22" height="108" fill={`url(#${id}-ribbon)`} />
      <rect x="12" y="20" width="186" height="3" rx="1.5" fill="#ffffff" opacity="0.45" />
    </svg>
  );
}

/** The lid, with its bow, flying off (decorative). */
export function BoxLid({
  palette,
  className,
  style,
}: {
  palette: BoxPalette;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 190 96" aria-hidden="true" className={className} style={style}>
      <Gradients id={id} palette={palette} />
      <rect x="8" y="50" width="174" height="34" rx="9" fill={`url(#${id}-lid)`} />
      <rect x="84" y="50" width="22" height="34" fill={`url(#${id}-ribbon)`} />
      <path d="M95 50 C 72 16, 40 24, 54 46 C 61 54, 80 53, 95 50 Z" fill={`url(#${id}-ribbon)`} />
      <path
        d="M95 50 C 118 16, 150 24, 136 46 C 129 54, 110 53, 95 50 Z"
        fill={`url(#${id}-ribbon)`}
      />
      <circle cx="95" cy="49" r="8" fill={palette.knot} />
      <rect x="12" y="54" width="166" height="4" rx="2" fill="#ffffff" opacity="0.45" />
    </svg>
  );
}
