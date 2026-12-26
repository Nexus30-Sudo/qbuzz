import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  labelColor,
  labelPlacement,
  rotationFor,
  sliceAngle,
  slicePath,
  SpinWheel,
} from '../src/spin-wheel';

const slices = [
  { id: 'coffee', label: 'Free coffee', color: '#5634e6' },
  { id: 'ten-off', label: '10% off', color: '#ffb020' },
  { id: 'try-1', label: 'Try again', color: '#e2dfec' },
  { id: 'cookie', label: 'Free cookie', color: '#36209a' },
];

describe('wheel geometry', () => {
  it('stops with the centre of the assigned slice under the pointer, always moving forward', async () => {
    await fc.assert(
      fc.property(
        fc
          .integer({ min: 4, max: 12 })
          .chain((count) => fc.tuple(fc.constant(count), fc.integer({ min: 0, max: count - 1 }))),
        fc.integer({ min: 0, max: 100_000 }),
        ([count, index], from) => {
          const rotation = rotationFor(index, count, from);
          const centre = ((index + 0.5) * sliceAngle(count) + rotation) % 360;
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
  });

  it('keeps labels upright on both halves of the wheel', () => {
    expect(labelPlacement(0, 4, 96, 100).rotate).toBe(-45);
    expect(labelPlacement(3, 4, 96, 100).rotate).toBe(405);
  });

  it('picks the label colour with the better contrast', () => {
    expect(labelColor('#5634e6')).toBe('#ffffff');
    expect(labelColor('#ffb020')).toBe('#1b1729');
    expect(labelColor('#e2dfec')).toBe('#1b1729');
  });
});

describe('SpinWheel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is one image with an accessible name that lists every slice', async () => {
    const { container } = render(
      <SpinWheel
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
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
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
