import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import * as fc from 'fast-check';
import { DEFAULT_BRAND_COLORS } from '@qbuzz/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { luminance } from '../src/spin-wheel/color';
import {
  brandStyle,
  labelOutline,
  WHEEL_SHINE_ORDER,
  withShine,
  PREVIEW_BRAND_COLORS,
  sliceColorIndex,
  wheelThemeFor,
  Confetti,
  contrastRatio,
  labelColor,
  labelPlacement,
  mixHex,
  rotationFor,
  sliceAngle,
  sliceLabelColor,
  slicePath,
  SpinWheel,
  STAGE_THEMES,
  WHEEL_STYLE_ORDER,
  WHEEL_THEMES,
} from '../src/spin-wheel';

const slices = [
  { id: 'coffee', label: 'Free coffee' },
  { id: 'ten-off', label: '10% off' },
  { id: 'try-1', label: 'Try again' },
  { id: 'cookie', label: 'Free cookie' },
];

describe('wheel geometry', () => {
  it('stops with the centre of the assigned slice under the pointer, always moving forward', async () => {
    await fc.assert(
      fc.property(
        fc
          .integer({ min: 4, max: 12 })
          .chain((count) => fc.tuple(fc.constant(count), fc.integer({ min: 0, max: count - 1 }))),
        fc.integer({ min: 0, max: 100_000 }),
        fc.constantFrom(0, 90),
        ([count, index], from, pointer) => {
          const rotation = rotationFor(index, count, from, 5, pointer);
          const centre =
            ((((index + 0.5) * sliceAngle(count) + rotation - pointer) % 360) + 360) % 360;
          expect(Math.min(centre, 360 - centre)).toBeLessThan(1e-6);
          expect(rotation).toBeGreaterThanOrEqual(from + 5 * 360);
          expect(rotation).toBeLessThan(from + 6 * 360);
        },
      ),
    );
  });

  it('draws slices that start at the pointer and meet without gaps', () => {
    expect(slicePath(0, 4, 96, 100)).toBe('M 100 100 L 100 4 A 96 96 0 0 1 196 100 Z');
    expect(slicePath(3, 4, 96, 100)).toBe('M 100 100 L 4 100 A 96 96 0 0 1 100 4 Z');
    expect(labelPlacement(0, 4, 96, 100).rotate).toBe(-45);
    expect(labelColor('#5634e6')).toBe('#ffffff');
  });
});

describe('the six styles stay readable', () => {
  it.each(WHEEL_STYLE_ORDER)(
    '%s: every slice label reaches 4.5:1 where it sits, in its designed colour',
    (style) => {
      const theme = WHEEL_THEMES[style];
      theme.slices.forEach(([light, dark], k) => {
        let background = mixHex(light, dark, 0.59);
        if (theme.sliceOpacity !== undefined)
          background = mixHex(background, theme.rim[1], 1 - theme.sliceOpacity);
        const color = sliceLabelColor(theme, k);
        expect(contrastRatio(color, background), `${style} slice ${k}`).toBeGreaterThanOrEqual(4.5);
        expect(color, `${style} slice ${k} keeps the approved label colour`).toBe(theme.labels[k]);
      });
      const hub = mixHex(theme.hub[0], theme.hub[1], 0.5);
      expect(contrastRatio(theme.hubText, hub), `${style} centre button`).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );

  it.each(WHEEL_STYLE_ORDER)('%s: the Spin button text reaches 3:1 (large bold text)', (style) => {
    const [background, text] = STAGE_THEMES[style].cta;
    const stops = background.match(/#[0-9a-f]{6}/gi) ?? [];
    for (const stop of stops)
      expect(contrastRatio(text, stop), `${style} ${stop}`).toBeGreaterThanOrEqual(3);
  });
});

describe('SpinWheel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(WHEEL_STYLE_ORDER)(
    '%s renders as one named image with no accessibility violations',
    async (style) => {
      const { container } = render(
        <SpinWheel
          wheelStyle={style}
          slices={slices}
          rotation={0}
          spinning={false}
          durationMs={4000}
          label="Prize wheel"
        />,
      );
      expect(
        screen.getByRole('img', {
          name: 'Prize wheel: Free coffee, 10% off, Try again, Free cookie',
        }),
      ).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
      const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
      expect(results.violations.map((violation) => violation.id)).toEqual([]);
    },
  );

  it('makes the centre a Spin button when the page can spin', async () => {
    const onSpin = vi.fn();
    render(
      <SpinWheel
        wheelStyle="royal"
        slices={slices}
        rotation={0}
        spinning={false}
        durationMs={4000}
        label="Wheel"
        onSpin={onSpin}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Spin the wheel' }));
    expect(onSpin).toHaveBeenCalledTimes(1);
  });

  it('animates only while spinning, to the rotation it is given', () => {
    const { rerender } = render(
      <SpinWheel slices={slices} rotation={0} spinning={false} durationMs={4000} label="Wheel" />,
    );
    const rotor = screen.getByTestId('wheel-rotor');
    expect(rotor.style.transition).toBe('none');
    rerender(
      <SpinWheel slices={slices} rotation={1845} spinning durationMs={4000} label="Wheel" />,
    );
    expect(rotor.style.transform).toBe('rotate(1845deg)');
    expect(rotor.style.transition).toContain('4000ms');
  });

  it('finishes straight away when the user prefers reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const onSpinEnd = vi.fn();
    render(
      <SpinWheel
        slices={slices}
        rotation={1845}
        spinning
        durationMs={4000}
        label="Wheel"
        onSpinEnd={onSpinEnd}
      />,
    );
    await vi.waitFor(() => expect(onSpinEnd).toHaveBeenCalledTimes(1));
  });
});

describe('Confetti', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('bursts 64 pieces in the style colours', async () => {
    render(<Confetti burst={1} colors={['#f6c453', '#ffffff']} shape="ribbon" originY={300} />);
    await vi.waitFor(() => expect(screen.getByTestId('confetti').children).toHaveLength(64));
  });

  it('shows nothing to people who prefer reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    render(<Confetti burst={1} colors={['#f6c453']} shape="star" originY={300} />);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(screen.queryByTestId('confetti')).toBeNull();
  });
});

const hex = fc
  .tuple(
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
    fc.integer({ min: 0, max: 255 }),
  )
  .map(([r, g, b]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
const brandColors = fc.record({ main: hex, second: hex, highlight: hex });
const INK = '#1b1729';

/** The lightest colour page text can sit on: the page under its stronger glow. */
function pageWorstCase(style: ReturnType<typeof brandStyle>): string {
  const page = /#[0-9a-f]{6}/.exec(style.stage.background)?.[0] ?? '#000000';
  const tinted = style.halos.map((halo) => {
    const [r, g, b, a] = (/rgba\(([^)]+)\)/.exec(halo)?.[1] ?? '0,0,0,0').split(',').map(Number);
    const color = `#${[r, g, b].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('')}`;
    return mixHex(page, color, a ?? 0);
  });
  return tinted.reduce(
    (x, y) => (contrastRatio('#ffffff', y) < contrastRatio('#ffffff', x) ? y : x),
    page,
  );
}

describe('odd slice counts', () => {
  it('never gives the last slice the colour of the first slice beside it', () => {
    for (const style of WHEEL_STYLE_ORDER) {
      if (style === 'luxe') continue; // every Luxe slice is deliberately the same black
      const theme = wheelThemeFor(style);
      for (let count = 4; count <= 12; count += 1) {
        const colors = Array.from({ length: count }, (_, i) => sliceColorIndex(theme, i, count));
        colors.forEach((color, i) => {
          expect(color, `${style}, ${count} slices, slice ${i}`).not.toBe(colors[(i + 1) % count]);
        });
      }
    }
  });
});

describe('labels under the shine', () => {
  it.each(WHEEL_STYLE_ORDER)(
    '%s: light labels stay at 4.5:1 at every shine level, on the winning slice too',
    (style) => {
      for (const shine of WHEEL_SHINE_ORDER) {
        const theme = withShine(wheelThemeFor(style), shine);
        const palette = [...theme.slices, ...(theme.closingSlice ? [theme.closingSlice] : [])];
        palette.forEach(([light, dark], k) => {
          const label = sliceLabelColor(theme, k);
          if (luminance(label) < 0.4) return;
          for (const winning of [false, true]) {
            const outline = labelOutline(theme, k, winning);
            const where = `${style}, ${shine}, colour ${k}${winning ? ', winning' : ''}`;
            if (outline !== undefined) {
              expect(
                contrastRatio(label, mixHex(outline, '#ffffff', theme.gloss)),
                where,
              ).toBeGreaterThanOrEqual(4.5);
            } else {
              let background = mixHex(light, dark, 0.59);
              if (theme.sliceOpacity !== undefined)
                background = mixHex(background, theme.rim[1], 1 - theme.sliceOpacity);
              const wash = 1 - (1 - (winning ? 0.34 : 0)) * (1 - theme.gloss);
              expect(
                contrastRatio(label, mixHex(background, '#ffffff', wash)),
                where,
              ).toBeGreaterThanOrEqual(4.5);
            }
          }
        });
      }
    },
  );

  it('draws the shine at the chosen level, with no outlines on a flat wheel until a slice wins', () => {
    const wheel = (shine: 'glossy' | 'soft' | 'flat', winIndex = -1) =>
      render(
        <SpinWheel
          wheelStyle="neon"
          shine={shine}
          slices={slices}
          rotation={0}
          spinning={false}
          durationMs={4000}
          winIndex={winIndex}
          label="Wheel"
        />,
      ).container;
    const glossStop = (container: HTMLElement) =>
      container.querySelector('radialGradient[id$="gloss"] stop')?.getAttribute('stop-opacity');
    const outlined = (container: HTMLElement) =>
      [...container.querySelectorAll('text')].filter((text) => text.hasAttribute('stroke'));
    const gloss = wheelThemeFor('neon').gloss;
    const glossy = wheel('glossy');
    expect(Number(glossStop(glossy))).toBeCloseTo(gloss);
    expect(outlined(glossy).length).toBeGreaterThan(0);
    expect(Number(glossStop(wheel('soft')))).toBeCloseTo(gloss / 2);
    const flat = wheel('flat');
    expect(Number(glossStop(flat))).toBe(0);
    expect(outlined(flat)).toHaveLength(0);
    const flatWin = wheel('flat', 1);
    expect(outlined(flatWin).map((text) => text.textContent)).not.toContain('Free coffee');
  });
});

describe('brand colours', () => {
  it('starts from the same colours as the API default', () => {
    expect(PREVIEW_BRAND_COLORS).toEqual(DEFAULT_BRAND_COLORS);
    expect(brandStyle(DEFAULT_BRAND_COLORS).adjusted).toEqual([]);
  });

  it('keeps every label, button and page text readable whatever three colours are picked', async () => {
    await fc.assert(
      fc.property(brandColors, (colors) => {
        const style = brandStyle(colors);
        const { wheel, stage } = style;
        const palette = [...wheel.slices, ...(wheel.closingSlice ? [wheel.closingSlice] : [])];
        palette.forEach(([light, dark], k) => {
          const text = sliceLabelColor(wheel, k);
          const reading =
            text === '#ffffff' ? mixHex(light, dark, 0.23) : mixHex(light, dark, 0.95);
          expect(contrastRatio(text, reading)).toBeGreaterThanOrEqual(4.5);
          for (const winning of [false, true]) {
            const outline = labelOutline(wheel, k, winning);
            if (outline !== undefined)
              expect(
                contrastRatio(text, mixHex(outline, '#ffffff', wheel.gloss)),
              ).toBeGreaterThanOrEqual(4.5);
          }
        });
        const [hubLight, hubDark] = wheel.hub;
        const hubReading =
          wheel.hubText === INK ? mixHex(hubLight, hubDark, 0.73) : mixHex(hubLight, hubDark, 0.16);
        expect(contrastRatio(wheel.hubText, hubReading)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(stage.cta[1], stage.cta[0])).toBeGreaterThanOrEqual(4.5);
        const page = pageWorstCase(style);
        expect(contrastRatio('#ffffff', mixHex(page, '#ffffff', 0.12))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(stage.subtext, page)).toBeGreaterThanOrEqual(4.5);
        for (const stop of stage.titleGradient.match(/#[0-9a-f]{6}/g) ?? [])
          expect(contrastRatio(stop, page)).toBeGreaterThanOrEqual(3);
      }),
      { numRuns: 400 },
    );
  });

  it('says which colours it darkened, so the merchant knows', () => {
    expect(
      brandStyle({ main: '#808080', second: '#ffffff', highlight: '#facc15' }).adjusted,
    ).toEqual(['main']);
  });

  it('draws the wheel in the business colours', () => {
    const { container } = render(
      <SpinWheel
        wheelStyle="brand"
        brandColors={{ main: '#1e3a8a', second: '#fef3c7', highlight: '#e11d48' }}
        slices={slices}
        rotation={0}
        spinning={false}
        durationMs={4000}
        label="Wheel"
      />,
    );
    const stops = [...container.querySelectorAll('stop')].map((stop) =>
      stop.getAttribute('stop-color'),
    );
    expect(stops).toContain('#1e3a8a');
    expect(stops).toContain('#fef3c7');
  });
});
