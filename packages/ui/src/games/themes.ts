/**
 * Colours for Scratch & Win and Mystery Box in each of the seven styles (canvas "QBUZZ vouchers and
 * counter screens", approved 27 Dec 2026, shown in Royal Gold). The page around the game is the
 * wheel's stage (stageThemeFor); these add the card's frame, foil and face, and the boxes.
 */
import type { BrandColors, WheelStyle } from '@qbuzz/contracts';
import { contrastRatio, mixHex } from '../spin-wheel/color';
import { PREVIEW_BRAND_COLORS } from '../spin-wheel/themes';

/** The face under the scratch layer, also the prize card that rises out of a box. */
export interface ResultFace {
  /** CSS background. */
  surface: string;
  text: string;
  /** Round badge behind the prize icon: background, icon. */
  badge: readonly [string, string];
}

export interface ScratchTheme extends ResultFace {
  /** CSS background of the card's frame. */
  frame: string;
  /** Five colour stops of the metallic scratch layer, drawn corner to corner. */
  foil: readonly [string, string, string, string, string];
  /** The small sparkles printed on the foil. */
  pattern: string;
  /** The "SCRATCH HERE" pill: background, text. */
  label: readonly [string, string];
  /** Soft glow around the frame once a prize shows. */
  glow: string;
}

export interface BoxPalette {
  body: readonly [string, string];
  lid: readonly [string, string];
  /** Ribbon, across the box: edge, middle, edge. */
  ribbon: readonly [string, string, string];
  knot: string;
}

export interface BoxTheme {
  /** Boxes alternate between the two palettes. */
  boxes: readonly [BoxPalette, BoxPalette];
  /** Light rays behind the opened box. */
  rays: string;
  /** Glow under each closed box. */
  glow: string;
  face: ResultFace;
}

const WHITE = '#ffffff';
const BLACK = '#000000';
const INK = '#1b1729';

const ROYAL_FACE: ResultFace = {
  surface: 'radial-gradient(90% 90% at 50% 45%, #fffbea 0%, #fff1c4 60%, #f5d988 100%)',
  text: '#5a070c',
  badge: ['#5a070c', '#fff1b8'],
};
const NEON_FACE: ResultFace = { surface: WHITE, text: INK, badge: ['#6d45ee', WHITE] };
const FESTIVE_FACE: ResultFace = {
  surface: 'radial-gradient(90% 90% at 50% 45%, #fffaf0 0%, #fff3d6 60%, #ffd27a 100%)',
  text: '#5e0b36',
  badge: ['#5e0b36', '#ffd27a'],
};
const COSMIC_FACE: ResultFace = {
  surface: 'radial-gradient(90% 90% at 50% 40%, #2a1a6e 0%, #140b3a 70%, #0a0522 100%)',
  text: WHITE,
  badge: ['#a8fbff', '#140b3a'],
};
const LUXE_FACE: ResultFace = {
  surface: 'linear-gradient(160deg, #1c1c20 0%, #0b0b0d 100%)',
  text: '#f3e6c8',
  badge: ['#c9a66b', '#141416'],
};
const CLASSIC_FACE: ResultFace = { surface: WHITE, text: INK, badge: ['#5634e6', WHITE] };

export const SCRATCH_THEMES: Record<Exclude<WheelStyle, 'brand'>, ScratchTheme> = {
  royal: {
    ...ROYAL_FACE,
    frame:
      'linear-gradient(135deg, #fff3c4 0%, #d99a26 30%, #fff1b8 52%, #b97a16 78%, #ffe7a0 100%)',
    foil: ['#f4cf6a', '#fff2c2', '#e2ab3b', '#ffe597', '#c58a1e'],
    pattern: 'rgba(122,18,9,0.13)',
    label: ['#5a070c', '#fff1b8'],
    glow: 'rgba(255,214,107,0.35)',
  },
  neon: {
    ...NEON_FACE,
    frame: 'linear-gradient(135deg, #7ff0e2 0%, #b9a2ff 50%, #ff95b6 100%)',
    foil: ['#c9c3ff', '#ffffff', '#9ee9ff', '#ffc2d6', '#a487ff'],
    pattern: 'rgba(18,15,46,0.12)',
    label: ['#120f2e', WHITE],
    glow: 'rgba(164,135,255,0.45)',
  },
  festive: {
    ...FESTIVE_FACE,
    frame: 'linear-gradient(135deg, #fff1b0 0%, #ff9933 35%, #ffd27a 60%, #e67e00 100%)',
    foil: ['#ffd27a', '#fff1b0', '#ff9933', '#ffc107', '#e67e00'],
    pattern: 'rgba(94,11,54,0.14)',
    label: ['#5e0b36', '#fff0c2'],
    glow: 'rgba(255,170,40,0.4)',
  },
  cosmic: {
    ...COSMIC_FACE,
    frame: 'linear-gradient(135deg, #a8fbff 0%, #c4b0ff 50%, #ffb0ec 100%)',
    foil: ['#d9dcff', '#ffffff', '#b9f7ff', '#ffd1f2', '#b9b2ff'],
    pattern: 'rgba(27,15,74,0.14)',
    label: ['#1b0f4a', WHITE],
    glow: 'rgba(155,246,255,0.4)',
  },
  luxe: {
    ...LUXE_FACE,
    frame: 'linear-gradient(135deg, #f7e3b5 0%, #a9803f 40%, #f7e3b5 60%, #8a6a33 100%)',
    foil: ['#cfb27a', '#f7e3b5', '#a9803f', '#e9d3a0', '#8a6a33'],
    pattern: 'rgba(20,20,22,0.14)',
    label: ['#141416', '#f3e6c8'],
    glow: 'rgba(217,187,126,0.35)',
  },
  classic: {
    ...CLASSIC_FACE,
    frame: 'linear-gradient(135deg, #8e72f9 0%, #5634e6 50%, #36209a 100%)',
    foil: ['#d9dde4', '#ffffff', '#b9bfc9', '#eef0f4', '#a5acb8'],
    pattern: 'rgba(54,32,154,0.12)',
    label: ['#5634e6', WHITE],
    glow: 'rgba(86,52,230,0.3)',
  },
};

export const BOX_THEMES: Record<Exclude<WheelStyle, 'brand'>, BoxTheme> = {
  royal: {
    boxes: [
      {
        body: ['#b0141f', '#5a070c'],
        lid: ['#d21d2e', '#7a0a12'],
        ribbon: ['#c98a1a', '#fff1b8', '#d99a26'],
        knot: '#f6c453',
      },
      {
        body: ['#fff1c4', '#e3a93c'],
        lid: ['#fff7da', '#f0c35a'],
        ribbon: ['#5a070c', '#c0182a', '#6e070d'],
        knot: '#8e0d16',
      },
    ],
    rays: 'rgba(255,241,184,0.32)',
    glow: 'rgba(255,214,107,0.28)',
    face: ROYAL_FACE,
  },
  neon: {
    boxes: [
      {
        body: ['#7b5cf0', '#3b2a9c'],
        lid: ['#9b82ff', '#5a3fd6'],
        ribbon: ['#2fbfae', '#7ff0e2', '#38c9b8'],
        knot: '#5fe0d0',
      },
      {
        body: ['#ff7aa2', '#c2335f'],
        lid: ['#ff9ab8', '#e04b7c'],
        ribbon: ['#e0a800', '#ffe08a', '#f0b400'],
        knot: '#ffd166',
      },
    ],
    rays: 'rgba(185,162,255,0.3)',
    glow: 'rgba(127,240,226,0.25)',
    face: NEON_FACE,
  },
  festive: {
    boxes: [
      {
        body: ['#a3195f', '#4a0d2e'],
        lid: ['#c2236f', '#6e1240'],
        ribbon: ['#e68a00', '#ffd27a', '#ff9933'],
        knot: '#ffb300',
      },
      {
        body: ['#ffe08a', '#ff9933'],
        lid: ['#fff1b0', '#ffc94d'],
        ribbon: ['#4a0d2e', '#a3195f', '#5e0b36'],
        knot: '#8a1450',
      },
    ],
    rays: 'rgba(255,210,122,0.32)',
    glow: 'rgba(255,170,40,0.3)',
    face: FESTIVE_FACE,
  },
  cosmic: {
    boxes: [
      {
        body: ['#5b47c9', '#1f1366'],
        lid: ['#7a66e6', '#3a2a9c'],
        ribbon: ['#6fd8e0', '#d8feff', '#8be9f0'],
        knot: '#a8fbff',
      },
      {
        body: ['#2b7bb5', '#0f2f57'],
        lid: ['#4aa3d9', '#1a4f86'],
        ribbon: ['#d77fc4', '#ffd6f4', '#ff9fe3'],
        knot: '#ffb0ec',
      },
    ],
    rays: 'rgba(168,251,255,0.28)',
    glow: 'rgba(196,176,255,0.3)',
    face: COSMIC_FACE,
  },
  luxe: {
    boxes: [
      {
        body: ['#34343b', '#0b0b0d'],
        lid: ['#46464f', '#18181c'],
        ribbon: ['#a9803f', '#f7e3b5', '#c9a66b'],
        knot: '#d9bb7e',
      },
      {
        body: ['#f7e3b5', '#c9a66b'],
        lid: ['#fff3d6', '#e2c58e'],
        ribbon: ['#0b0b0d', '#3a3a42', '#141416'],
        knot: '#141416',
      },
    ],
    rays: 'rgba(247,227,181,0.22)',
    glow: 'rgba(217,187,126,0.22)',
    face: LUXE_FACE,
  },
  classic: {
    boxes: [
      {
        body: ['#7b5cf0', '#4526c2'],
        lid: ['#9a84ff', '#5634e6'],
        ribbon: ['#e69500', '#ffd36b', '#ffb020'],
        knot: '#ffb020',
      },
      {
        body: ['#ffffff', '#e7e0ff'],
        lid: ['#ffffff', '#f4f1ff'],
        ribbon: ['#36209a', '#8e72f9', '#5634e6'],
        knot: '#5634e6',
      },
    ],
    rays: 'rgba(142,114,249,0.25)',
    glow: 'rgba(86,52,230,0.18)',
    face: CLASSIC_FACE,
  },
};

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** The colour darkened until white text on it reaches 4.5:1. */
function darkForWhite(color: string): string {
  let dark = color.toLowerCase();
  for (let step = 1; step <= 20 && contrastRatio(WHITE, dark) < 4.5; step += 1) {
    dark = mixHex(color, BLACK, step * 0.05);
  }
  return dark;
}

const brandCache = new Map<string, { scratch: ScratchTheme; box: BoxTheme }>();

/** "Your brand colours" for the two games, from the business's three colours. */
function brandGames(colors: BrandColors): { scratch: ScratchTheme; box: BoxTheme } {
  const main = colors.main.toLowerCase();
  const second = colors.second.toLowerCase();
  const highlight = colors.highlight.toLowerCase();
  const key = main + second + highlight;
  const cached = brandCache.get(key);
  if (cached !== undefined) return cached;
  const deep = darkForWhite(main);
  const face: ResultFace = { surface: WHITE, text: INK, badge: [deep, WHITE] };
  const games = {
    scratch: {
      ...face,
      frame: `linear-gradient(135deg, ${mixHex(highlight, WHITE, 0.5)} 0%, ${highlight} 45%, ${mixHex(highlight, BLACK, 0.25)} 100%)`,
      foil: [
        mixHex(highlight, WHITE, 0.35),
        mixHex(highlight, WHITE, 0.75),
        highlight,
        mixHex(highlight, WHITE, 0.55),
        mixHex(highlight, BLACK, 0.2),
      ],
      pattern: 'rgba(0,0,0,0.12)',
      label: [deep, WHITE],
      glow: rgba(highlight, 0.35),
    } satisfies ScratchTheme,
    box: {
      boxes: [
        {
          body: [mixHex(main, WHITE, 0.15), mixHex(main, BLACK, 0.45)],
          lid: [mixHex(main, WHITE, 0.3), mixHex(main, BLACK, 0.2)],
          ribbon: [mixHex(highlight, BLACK, 0.2), mixHex(highlight, WHITE, 0.5), highlight],
          knot: highlight,
        },
        {
          body: [mixHex(second, WHITE, 0.2), mixHex(second, BLACK, 0.35)],
          lid: [mixHex(second, WHITE, 0.35), mixHex(second, BLACK, 0.1)],
          ribbon: [mixHex(main, BLACK, 0.4), mixHex(main, WHITE, 0.2), main],
          knot: main,
        },
      ],
      rays: rgba(highlight, 0.28),
      glow: rgba(second, 0.25),
      face,
    } satisfies BoxTheme,
  };
  if (brandCache.size >= 64) {
    const oldest = brandCache.keys().next().value;
    if (oldest !== undefined) brandCache.delete(oldest);
  }
  brandCache.set(key, games);
  return games;
}

export function scratchThemeFor(style: WheelStyle, brand?: BrandColors): ScratchTheme {
  return style === 'brand'
    ? brandGames(brand ?? PREVIEW_BRAND_COLORS).scratch
    : SCRATCH_THEMES[style];
}

export function boxThemeFor(style: WheelStyle, brand?: BrandColors): BoxTheme {
  return style === 'brand' ? brandGames(brand ?? PREVIEW_BRAND_COLORS).box : BOX_THEMES[style];
}
