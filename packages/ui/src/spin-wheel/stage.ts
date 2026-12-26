import type { BrandColors } from '@qbuzz/contracts';
import { seededRandom } from './celebration';
import { brandStyle, PREVIEW_BRAND_COLORS, type DecorKind } from './themes';

/** One decorative shape behind the customer page (sparkles, petals, stars…). */
export interface DecorItem {
  x: number;
  y: number;
  width: number;
  height: number;
  background: string;
  radius: string;
  rotate: number;
  opacity: number;
  filter: string;
  shadow: string;
  twinkle: boolean;
}

const cache = new Map<string, DecorItem[]>();

/** Decor for a 390×844 phone stage; deterministic per style (and per colour set for the brand style). */
export function stageDecor(kind: DecorKind, brand?: BrandColors): DecorItem[] {
  const colors = brand ?? PREVIEW_BRAND_COLORS;
  const key =
    kind === 'brand'
      ? `brand:${colors.main}${colors.second}${colors.highlight}`.toLowerCase()
      : kind;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const random = seededRandom(kind.length * 977 + 13);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const at = (w: number, h: number) => ({
    x: r1(random() * (390 - w)),
    y: r1(random() * (844 - h)),
  });
  const items: DecorItem[] = [];
  const base = {
    rotate: 0,
    opacity: 1,
    filter: 'none',
    shadow: 'none',
    radius: '50%',
    twinkle: false,
  };
  const add = (
    count: number,
    make: (
      i: number,
    ) => Partial<DecorItem> & Pick<DecorItem, 'x' | 'y' | 'width' | 'height' | 'background'>,
  ) => {
    for (let i = 0; i < count; i += 1) items.push({ ...base, ...make(i) });
  };
  const dot = (size: number, background: string, extra: Partial<DecorItem> = {}) => ({
    ...at(size, size),
    width: size,
    height: size,
    background,
    twinkle: true,
    ...extra,
  });
  if (kind === 'royal') {
    add(12, () => {
      const h = 20 + random() * 14;
      return {
        ...at(6, h),
        width: 6,
        height: h,
        radius: '3px',
        rotate: r1(random() * 360),
        background: 'linear-gradient(180deg, #fff1b8, #d4a017)',
        opacity: 0.85,
        shadow: '0 0 8px rgba(255,215,106,0.45)',
      };
    });
    add(26, () =>
      dot(2 + random() * 3, '#fff3c4', { shadow: '0 0 10px 2px rgba(255,216,107,0.75)' }),
    );
  } else if (kind === 'neon') {
    add(20, () => dot(2 + random() * 2, '#ffffff', { opacity: 0.6 }));
  } else if (kind === 'festive') {
    add(16, () => ({
      ...at(10, 16),
      width: 10,
      height: 16,
      radius: '50% 50% 50% 50% / 65% 65% 35% 35%',
      rotate: r1(random() * 360),
      background: random() > 0.5 ? '#ffb300' : '#ff7a00',
      opacity: 0.9,
    }));
    add(12, () => dot(6, '#ffd27a', { shadow: '0 0 14px 6px rgba(255,170,40,0.5)' }));
  } else if (kind === 'cosmic') {
    add(1, () => ({
      x: -40,
      y: 70,
      width: 470,
      height: 150,
      rotate: -14,
      opacity: 0.85,
      background:
        'linear-gradient(90deg, rgba(138,255,193,0), rgba(138,255,193,0.32), rgba(176,140,255,0.32), rgba(176,140,255,0))',
      filter: 'blur(28px)',
    }));
    add(1, () => ({
      x: -60,
      y: 620,
      width: 480,
      height: 140,
      rotate: 10,
      opacity: 0.7,
      background:
        'linear-gradient(90deg, rgba(255,176,236,0), rgba(255,176,236,0.28), rgba(155,246,255,0.28), rgba(155,246,255,0))',
      filter: 'blur(30px)',
    }));
    add(64, () => {
      const size = 1 + random() * 2.2;
      return dot(size, '#ffffff', {
        opacity: 0.5 + random() * 0.5,
        shadow: size > 2.4 ? '0 0 6px rgba(200,230,255,0.9)' : 'none',
      });
    });
  } else if (kind === 'luxe') {
    add(2, (i) => ({
      x: -70,
      y: 180 + i * 420,
      width: 540,
      height: 1,
      radius: '0',
      rotate: -24,
      opacity: 0.55,
      background:
        'linear-gradient(90deg, rgba(217,187,126,0), rgba(217,187,126,0.6), rgba(217,187,126,0))',
    }));
    add(34, () => dot(1 + random() * 1.8, '#d9bb7e', { opacity: 0.75 }));
  } else if (kind === 'brand') {
    // Soft glows in the second and highlight colours, only as strong as readable text allows.
    const [first, second] = brandStyle(colors).halos;
    add(1, () => ({
      x: -100,
      y: 70,
      width: 320,
      height: 320,
      opacity: 0.8,
      background: first,
      filter: 'blur(55px)',
    }));
    add(1, () => ({
      x: 190,
      y: 540,
      width: 300,
      height: 300,
      opacity: 0.8,
      background: second,
      filter: 'blur(55px)',
    }));
    add(16, () => dot(2 + random() * 2.5, '#ffffff', { opacity: 0.55 }));
  } else {
    add(1, () => ({
      x: -90,
      y: 90,
      width: 300,
      height: 300,
      opacity: 0.7,
      background: 'rgba(142,114,249,0.28)',
      filter: 'blur(50px)',
    }));
    add(1, () => ({
      x: 200,
      y: 520,
      width: 280,
      height: 280,
      opacity: 0.7,
      background: 'rgba(255,176,32,0.22)',
      filter: 'blur(50px)',
    }));
    add(12, () => dot(5, '#8e72f9', { opacity: 0.4 }));
  }
  if (cache.size >= 64) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, items);
  return items;
}
