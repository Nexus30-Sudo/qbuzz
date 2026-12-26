/**
 * The six approved Spin & Win styles (design canvas "QBUZZ spin wheel themes", approved
 * 26 Dec 2026). Wheel tokens drive <SpinWheel>; stage tokens drive the customer page around it.
 * A few slice colours are a shade darker than the canvas so white labels reach 4.5:1 contrast.
 */
import type { WheelStyle } from '@qbuzz/contracts';

export type BulbKind = 'bulb' | 'stud' | 'marigold' | 'star' | 'diamond';
export type PointerKind = 'arrow' | 'pin' | 'flame' | 'crystal' | 'needle' | 'triangle';
export type ConfettiShape = 'ribbon' | 'petal' | 'star' | 'flake';
export type DecorKind = WheelStyle;

export interface WheelRing {
  r: number;
  stroke: string;
  width: number;
  opacity?: number;
  glow?: boolean;
}

export interface WheelTheme {
  font: string;
  fontWeight: number;
  italic?: boolean;
  uppercase: boolean;
  letterSpacing: number;
  /** Largest label size in wheel units (the wheel is 448 units wide). */
  fontSize: number;
  /** Average glyph width as a fraction of the font size, used to fit labels. */
  charWidth: number;
  sliceOpacity?: number;
  /** Radial gradient per slice, light (centre) to dark (rim); cycled around the wheel. */
  slices: readonly (readonly [string, string])[];
  /** Preferred label colour per slice colour; a readable fallback replaces any below 4.5:1. */
  labels: readonly string[];
  separator: string;
  separatorWidth: number;
  rim: readonly [string, string];
  rings: readonly WheelRing[];
  bulb: BulbKind;
  bulbs: number;
  bulbOn: string;
  bulbOff: string;
  glow: string;
  hub: readonly [string, string];
  hubRing: string;
  hubText: string;
  hubLabel: string;
  pointer: PointerKind;
  pointerFill: readonly [string, string];
  pointerStroke: string;
  /** transform-origin of the pointer inside its own box, so it flicks around its hinge. */
  pointerPivot: string;
  /** Where the pointer sits, in degrees clockwise from 12 o'clock. */
  pointerAngle: number;
  gloss: number;
}

export interface StageTheme {
  background: string;
  text: string;
  subtext: string;
  chip: string;
  chipBorder: string;
  titleFont: string;
  titleWeight: number;
  titleItalic: boolean;
  titleUppercase: boolean;
  titleLetterSpacing: string;
  titleSize: number;
  titleGradient: string;
  /** Spin button: background, text, border, shadow. */
  cta: readonly [string, string, string, string];
  /** Result card: background, text, border. */
  card: readonly [string, string, string];
  confetti: readonly string[];
  confettiShape: ConfettiShape;
  sound: { tick: number; wave: OscillatorType; win: readonly number[] };
}

export const WHEEL_STYLE_ORDER: readonly WheelStyle[] = [
  'royal',
  'neon',
  'festive',
  'cosmic',
  'luxe',
  'classic',
];

export const STYLE_INFO: Record<
  WheelStyle,
  { name: string; mood: string; bestFor: readonly string[] }
> = {
  royal: {
    name: 'Royal Gold',
    mood: 'Game-show glamour: crimson, gold and marquee lights.',
    bestFor: ['Restaurants', 'Jewellers', 'Openings'],
  },
  neon: {
    name: 'Neon Carnival',
    mood: 'Bright, playful colours on a moody stage.',
    bestFor: ['Cafés', 'Malls', 'Events'],
  },
  festive: {
    name: 'Festive Marigold',
    mood: 'Pongal and Diwali warmth: marigold, saffron and diya glow.',
    bestFor: ['Supermarkets', 'Sweet shops', 'Festivals'],
  },
  cosmic: {
    name: 'Cosmic Aurora',
    mood: 'A glowing, see-through wheel floating in space.',
    bestFor: ['Youth brands', 'Gaming', 'Launches'],
  },
  luxe: {
    name: 'Midnight Luxe',
    mood: 'Quiet black and champagne gold.',
    bestFor: ['Salons', 'Fine dining', 'Boutiques'],
  },
  classic: {
    name: 'QBUZZ Classic',
    mood: 'Clean, bright and on-brand. Works anywhere.',
    bestFor: ['Any business', 'Daytime', 'Bright rooms'],
  },
};

const JAKARTA = "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', system-ui, sans-serif";

export const WHEEL_THEMES: Record<WheelStyle, WheelTheme> = {
  royal: {
    font: "'Anton', Impact, sans-serif",
    fontWeight: 400,
    uppercase: true,
    letterSpacing: 0.6,
    fontSize: 23,
    charWidth: 0.46,
    slices: [
      ['#fdeaa6', '#d9a53a'],
      ['#e0222c', '#7a0a10'],
    ],
    labels: ['#6b0a10', '#ffe9a8'],
    separator: '#f6d27a',
    separatorWidth: 2,
    rim: ['#d01e28', '#5a070c'],
    rings: [
      { r: 180, stroke: '#f6cd63', width: 6 },
      { r: 185, stroke: '#5a070c', width: 2 },
      { r: 211, stroke: '#fff1b8', width: 1.5, opacity: 0.7 },
    ],
    bulb: 'bulb',
    bulbs: 24,
    bulbOn: '#fff7d6',
    bulbOff: '#9c6a1e',
    glow: '#ffd86b',
    hub: ['#f04a52', '#8a0b12'],
    hubRing: '#f6cd63',
    hubText: '#ffffff',
    hubLabel: 'SPIN!',
    pointer: 'arrow',
    pointerFill: ['#fff1b8', '#cf9325'],
    pointerStroke: '#7a4b0c',
    pointerPivot: '88% 50%',
    pointerAngle: 90,
    gloss: 0.32,
  },
  neon: {
    font: "'Fredoka', system-ui, sans-serif",
    fontWeight: 700,
    uppercase: false,
    letterSpacing: 0,
    fontSize: 21,
    charWidth: 0.53,
    slices: [
      ['#7ff0e2', '#1fb3a2'],
      ['#6e96d1', '#275bbd'],
      ['#ffb27a', '#f26a1b'],
      ['#a38fe0', '#603dd1'],
      ['#cc7792', '#b6325e'],
      ['#ffe08a', '#f2a91c'],
    ],
    labels: ['#073b35', '#ffffff', '#3b1600', '#ffffff', '#ffffff', '#3d2a00'],
    separator: 'rgba(20,16,60,0.35)',
    separatorWidth: 1.5,
    rim: ['#4a42a0', '#1b174a'],
    rings: [
      { r: 180, stroke: '#f5c542', width: 4 },
      { r: 212, stroke: '#f5c542', width: 2 },
    ],
    bulb: 'stud',
    bulbs: 12,
    bulbOn: '#ffe27a',
    bulbOff: '#d9a531',
    glow: '#ffd75e',
    hub: ['#ffffff', '#d9d4ef'],
    hubRing: '#f5c542',
    hubText: '#1b1729',
    hubLabel: 'SPIN',
    pointer: 'pin',
    pointerFill: ['#ffe08a', '#e0a823'],
    pointerStroke: '#8a5d0a',
    pointerPivot: '50% 25%',
    pointerAngle: 0,
    gloss: 0.28,
  },
  festive: {
    font: "'Baloo 2', system-ui, sans-serif",
    fontWeight: 800,
    uppercase: false,
    letterSpacing: 0,
    fontSize: 22,
    charWidth: 0.5,
    slices: [
      ['#ffc26b', '#ff8a00'],
      ['#f05a9a', '#b0105a'],
      ['#ffe27a', '#f2b705'],
      ['#51a95d', '#1b6b28'],
    ],
    labels: ['#4a1500', '#ffffff', '#4a3000', '#ffffff'],
    separator: '#fff0c2',
    separatorWidth: 2,
    rim: ['#c21c72', '#5e0b36'],
    rings: [
      { r: 180, stroke: '#ffc94a', width: 5 },
      { r: 212, stroke: '#ffc94a', width: 2 },
    ],
    bulb: 'marigold',
    bulbs: 22,
    bulbOn: '#ffb300',
    bulbOff: '#ff7a00',
    glow: '#ffcc4d',
    hub: ['#ffe39a', '#c98a14'],
    hubRing: '#fff0c2',
    hubText: '#5e0b36',
    hubLabel: 'SPIN',
    pointer: 'flame',
    pointerFill: ['#fff1b0', '#ff8f00'],
    pointerStroke: '#7a2a00',
    pointerPivot: '50% 20%',
    pointerAngle: 0,
    gloss: 0.28,
  },
  cosmic: {
    font: "'Space Grotesk', system-ui, sans-serif",
    fontWeight: 700,
    uppercase: false,
    letterSpacing: 0.4,
    fontSize: 21,
    charWidth: 0.52,
    sliceOpacity: 0.86,
    slices: [
      ['#a8fbff', '#4b2bd6'],
      ['#ffb0ec', '#6a22e0'],
      ['#91ccae', '#1261ba'],
      ['#d6be8d', '#be2d78'],
    ],
    labels: ['#ffffff', '#ffffff', '#ffffff', '#ffffff'],
    separator: 'rgba(233,251,255,0.75)',
    separatorWidth: 1.2,
    rim: ['#2a1a66', '#07031a'],
    rings: [
      { r: 181, stroke: '#9bf6ff', width: 4, glow: true },
      { r: 181, stroke: '#e9fbff', width: 1.5 },
      { r: 212, stroke: '#b08cff', width: 3, glow: true },
    ],
    bulb: 'star',
    bulbs: 32,
    bulbOn: '#f0fdff',
    bulbOff: '#6f5cff',
    glow: '#9bf6ff',
    hub: ['#ffffff', '#8f7dff'],
    hubRing: '#9bf6ff',
    hubText: '#1a0f3d',
    hubLabel: 'SPIN',
    pointer: 'crystal',
    pointerFill: ['#e9fbff', '#7c5cff'],
    pointerStroke: '#e9fbff',
    pointerPivot: '50% 20%',
    pointerAngle: 0,
    gloss: 0.42,
  },
  luxe: {
    font: "'Playfair Display', Georgia, serif",
    fontWeight: 700,
    italic: true,
    uppercase: false,
    letterSpacing: 0.3,
    fontSize: 21,
    charWidth: 0.5,
    slices: [
      ['#2e2e35', '#0c0c0e'],
      ['#3d3d46', '#17171b'],
    ],
    labels: ['#ecd4a2', '#ecd4a2'],
    separator: '#c9a66b',
    separatorWidth: 1.2,
    rim: ['#f0d9a6', '#8a6a35'],
    rings: [
      { r: 180, stroke: '#d9bb7e', width: 2 },
      { r: 186, stroke: '#d9bb7e', width: 0.8 },
      { r: 212, stroke: '#5c4320', width: 1 },
    ],
    bulb: 'diamond',
    bulbs: 16,
    bulbOn: '#fff6de',
    bulbOff: '#a9874e',
    glow: '#f7e3b5',
    hub: ['#2a2a2f', '#050506'],
    hubRing: '#d9bb7e',
    hubText: '#ecd4a2',
    hubLabel: 'Spin',
    pointer: 'needle',
    pointerFill: ['#f7e3b5', '#a9803f'],
    pointerStroke: '#5c4320',
    pointerPivot: '50% 10%',
    pointerAngle: 0,
    gloss: 0.16,
  },
  classic: {
    font: JAKARTA,
    fontWeight: 800,
    uppercase: false,
    letterSpacing: -0.2,
    fontSize: 20,
    charWidth: 0.55,
    slices: [
      ['#8466ff', '#5634e6'],
      ['#ffd06b', '#ffb020'],
      ['#4b36b8', '#29197a'],
      ['#ffe6a3', '#ffd36b'],
      ['#b6a2fd', '#8e72f9'],
      ['#f6f4fb', '#e2dfec'],
    ],
    labels: ['#ffffff', '#1b1729', '#ffffff', '#1b1729', '#1b1729', '#1b1729'],
    separator: '#ffffff',
    separatorWidth: 2.5,
    rim: ['#6f4ef5', '#29197a'],
    rings: [
      { r: 180, stroke: '#ffffff', width: 5 },
      { r: 212, stroke: '#8e72f9', width: 2 },
    ],
    bulb: 'stud',
    bulbs: 16,
    bulbOn: '#ffd36b',
    bulbOff: '#d39b2a',
    glow: '#ffd36b',
    hub: ['#ffd27a', '#ff9f0a'],
    hubRing: '#ffffff',
    hubText: '#29197a',
    hubLabel: 'SPIN',
    pointer: 'triangle',
    pointerFill: ['#ffd27a', '#ff9f0a'],
    pointerStroke: '#ffffff',
    pointerPivot: '50% 15%',
    pointerAngle: 0,
    gloss: 0.34,
  },
};

export const STAGE_THEMES: Record<WheelStyle, StageTheme> = {
  royal: {
    background: 'radial-gradient(120% 80% at 50% 40%, #b3121b 0%, #6e070d 48%, #2b0205 100%)',
    text: '#fff3d6',
    subtext: '#f7d991',
    chip: 'rgba(255,241,201,0.12)',
    chipBorder: 'rgba(255,233,168,0.45)',
    titleFont: "'Anton', Impact, sans-serif",
    titleWeight: 400,
    titleItalic: false,
    titleUppercase: true,
    titleLetterSpacing: '0.02em',
    titleSize: 40,
    titleGradient: 'linear-gradient(180deg, #fff6d1 0%, #f6c453 55%, #c98a1a 100%)',
    cta: [
      'linear-gradient(180deg, #ffe48a, #e0a52b)',
      '#5a070c',
      '#fff1b8',
      '0 12px 26px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.65)',
    ],
    card: ['linear-gradient(180deg, #fff7da, #f5cf6e)', '#5a070c', '#fff1b8'],
    confetti: ['#f6c453', '#fff1b8', '#d4a017', '#ffffff', '#e0303a'],
    confettiShape: 'ribbon',
    sound: { tick: 1500, wave: 'square', win: [523, 659, 784, 1047, 1319] },
  },
  neon: {
    background:
      'radial-gradient(70% 45% at 12% 14%, rgba(255,122,162,0.45), rgba(255,122,162,0) 70%), radial-gradient(70% 45% at 92% 88%, rgba(95,224,208,0.4), rgba(95,224,208,0) 70%), radial-gradient(60% 40% at 90% 20%, rgba(164,135,255,0.4), rgba(164,135,255,0) 70%), #120f2e',
    text: '#ffffff',
    subtext: '#d6d1ff',
    chip: 'rgba(255,255,255,0.1)',
    chipBorder: 'rgba(255,255,255,0.3)',
    titleFont: "'Fredoka', system-ui, sans-serif",
    titleWeight: 700,
    titleItalic: false,
    titleUppercase: false,
    titleLetterSpacing: '0',
    titleSize: 38,
    titleGradient: 'linear-gradient(90deg, #7ff0e2, #b9a2ff 50%, #ff95b6)',
    cta: [
      'linear-gradient(90deg, #e43f76, #6d45ee)',
      '#ffffff',
      'rgba(255,255,255,0.35)',
      '0 12px 28px rgba(109,69,238,0.45)',
    ],
    card: ['#ffffff', '#1b1729', '#ffffff'],
    confetti: ['#5fe0d0', '#6aa8ff', '#ff9a52', '#a487ff', '#ff7aa2', '#ffd166'],
    confettiShape: 'ribbon',
    sound: { tick: 1800, wave: 'square', win: [587, 740, 880, 1175] },
  },
  festive: {
    background: 'radial-gradient(110% 80% at 50% 38%, #8a1450 0%, #4a0d2e 55%, #22051a 100%)',
    text: '#fff3d6',
    subtext: '#ffd27a',
    chip: 'rgba(255,243,214,0.12)',
    chipBorder: 'rgba(255,210,122,0.5)',
    titleFont: "'Baloo 2', system-ui, sans-serif",
    titleWeight: 800,
    titleItalic: false,
    titleUppercase: false,
    titleLetterSpacing: '0',
    titleSize: 40,
    titleGradient: 'linear-gradient(180deg, #fff1b0, #ff9933)',
    cta: [
      'linear-gradient(180deg, #ffd27a, #ff9933)',
      '#5e0b36',
      '#fff0c2',
      '0 12px 26px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.6)',
    ],
    card: ['linear-gradient(180deg, #fff3d6, #ffd27a)', '#5e0b36', '#fff0c2'],
    confetti: ['#ff9933', '#ffc107', '#ff7a00', '#e2367f', '#ffd54f'],
    confettiShape: 'petal',
    sound: { tick: 1300, wave: 'square', win: [523, 587, 659, 784, 880] },
  },
  cosmic: {
    background: 'radial-gradient(120% 90% at 50% 32%, #1b0f4a 0%, #0a0522 52%, #030108 100%)',
    text: '#f2f0ff',
    subtext: '#b9b2ff',
    chip: 'rgba(233,251,255,0.08)',
    chipBorder: 'rgba(155,246,255,0.4)',
    titleFont: "'Unbounded', system-ui, sans-serif",
    titleWeight: 800,
    titleItalic: false,
    titleUppercase: false,
    titleLetterSpacing: '0',
    titleSize: 26,
    titleGradient: 'linear-gradient(90deg, #a8fbff, #c4b0ff 50%, #ffb0ec)',
    cta: [
      'linear-gradient(90deg, rgba(168,251,255,0.16), rgba(255,176,236,0.16))',
      '#ffffff',
      'rgba(155,246,255,0.75)',
      '0 0 26px rgba(155,246,255,0.35)',
    ],
    card: [
      'linear-gradient(135deg, rgba(168,251,255,0.2), rgba(255,176,236,0.2))',
      '#ffffff',
      'rgba(233,251,255,0.55)',
    ],
    confetti: ['#a8fbff', '#ffb0ec', '#b5ffd9', '#ffe2a8', '#ffffff'],
    confettiShape: 'star',
    sound: { tick: 2400, wave: 'sine', win: [659, 988, 1319, 1760] },
  },
  luxe: {
    background: 'linear-gradient(165deg, #1c1c20 0%, #0b0b0d 55%, #000000 100%)',
    text: '#f3e6c8',
    subtext: '#cdb27a',
    chip: 'rgba(217,187,126,0.08)',
    chipBorder: 'rgba(217,187,126,0.45)',
    titleFont: "'Playfair Display', Georgia, serif",
    titleWeight: 700,
    titleItalic: true,
    titleUppercase: false,
    titleLetterSpacing: '0',
    titleSize: 38,
    titleGradient: 'linear-gradient(180deg, #f7e3b5, #c9a66b)',
    cta: [
      'linear-gradient(180deg, #f7e3b5, #c9a66b)',
      '#141416',
      '#f7e3b5',
      '0 12px 26px rgba(0,0,0,0.5)',
    ],
    card: ['#121215', '#f3e6c8', '#c9a66b'],
    confetti: ['#d9bb7e', '#f7e3b5', '#a9803f', '#fff6de'],
    confettiShape: 'flake',
    sound: { tick: 1100, wave: 'triangle', win: [440, 554, 659, 880] },
  },
  classic: {
    background: 'radial-gradient(100% 65% at 50% 34%, #ffffff 0%, #f4f1ff 55%, #e7e0ff 100%)',
    text: '#1b1729',
    subtext: '#57536d',
    chip: '#ffffff',
    chipBorder: '#cbc7d9',
    titleFont: JAKARTA,
    titleWeight: 800,
    titleItalic: false,
    titleUppercase: false,
    titleLetterSpacing: '-0.02em',
    titleSize: 34,
    titleGradient: 'linear-gradient(90deg, #4526c2, #8e72f9)',
    cta: ['#5634e6', '#ffffff', '#5634e6', '0 12px 26px rgba(86,52,230,0.35)'],
    card: ['#ffffff', '#1b1729', '#e2dfec'],
    confetti: ['#5634e6', '#ffb020', '#8e72f9', '#ffd36b'],
    confettiShape: 'ribbon',
    sound: { tick: 1600, wave: 'square', win: [523, 659, 784, 1047] },
  },
};
