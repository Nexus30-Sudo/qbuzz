import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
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
