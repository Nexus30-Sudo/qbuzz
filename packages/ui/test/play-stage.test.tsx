import type { CampaignAppearance } from '@qbuzz/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayStage, SpinWheel, type PlayStageProps } from '../src/spin-wheel';

const slices = [
  { id: 'coffee', label: 'Free coffee', oddsPercent: 10 },
  { id: 'ten-off', label: '10% off', oddsPercent: 20 },
  { id: 'try-1', label: 'Try again', oddsPercent: 45.5 },
  { id: 'cookie', label: 'Free cookie', oddsPercent: 24.5 },
];

const allEffects: CampaignAppearance['effects'] = {
  lights: true,
  confetti: true,
  sound: true,
  vibration: true,
};

function stage(overrides: Partial<PlayStageProps> = {}) {
  const props: PlayStageProps = {
    appearance: { style: 'royal', effects: allEffects },
    businessLine: 'Demo Cafe · R.S. Puram',
    title: 'Pongal Spin & Win',
    slices,
    spinDurationMs: 4000,
    phase: 'idle',
    rotation: 0,
    result: null,
    canSpin: true,
    busy: false,
    onSpin: vi.fn(),
    onSpinEnd: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<PlayStage {...props} />) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('PlayStage', () => {
  it('shows the campaign, the hint and two ways to spin, with no accessibility violations', async () => {
    const { props, container } = stage();
    expect(screen.getByRole('heading', { level: 1, name: 'Pongal Spin & Win' })).toBeTruthy();
    expect(screen.getByText('Demo Cafe · R.S. Puram')).toBeTruthy();
    expect(screen.getByText('Tap SPIN in the middle of the wheel')).toBeTruthy();
    expect(screen.getByText('1 free spin today')).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'Spin the wheel' });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[1] as HTMLElement);
    expect(props.onSpin).toHaveBeenCalledTimes(1);
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  it('lets customers mute and remembers it; no sound button when the merchant turned sound off', async () => {
    const { unmount } = stage();
    const toggle = screen.getByRole('button', { name: 'Sound effects' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(window.localStorage.getItem('qbz-sound')).toBe('off');
    unmount();
    stage({ appearance: { style: 'neon', effects: { ...allEffects, sound: false } } });
    expect(screen.queryByRole('button', { name: 'Sound effects' })).toBeNull();
  });

  it('shows the result card once the wheel has stopped, and no Spin button', () => {
    stage({
      phase: 'done',
      result: { sliceIndex: 0, isPrize: true, title: 'Free coffee', note: 'Demo note.' },
    });
    expect(screen.getByText('You won')).toBeTruthy();
    expect(screen.getByText('Demo note.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('You won Free coffee.');
    expect(screen.queryByRole('button', { name: 'Spin the wheel' })).toBeNull();
    expect(screen.getByText('You have used today’s spin')).toBeTruthy();
  });

  it('hides the Spin buttons when the campaign is not open and shows the page alert', () => {
    render(
      <PlayStage {...stage({ canSpin: false }).props} canSpin={false}>
        <p>Not open right now</p>
      </PlayStage>,
    );
    expect(screen.queryAllByRole('button', { name: 'Spin the wheel' })).toHaveLength(0);
    expect(screen.getByText('Not open right now')).toBeTruthy();
  });

  it('lists every chance under Chances & rules', async () => {
    stage();
    await userEvent.click(screen.getByRole('button', { name: 'Chances & rules' }));
    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('45.5%');
    expect(dialog.textContent).toContain('nothing can be cashed out');
  });

  it('celebrates a win once when the wheel stops: vibration, then onSpinEnd', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const { props } = stage({
      phase: 'spinning',
      rotation: 1845,
      result: { sliceIndex: 0, isPrize: true, title: 'Free coffee', note: '' },
    });
    await vi.waitFor(() => expect(props.onSpinEnd).toHaveBeenCalledTimes(1));
    expect(vibrate).toHaveBeenCalledWith([30, 50, 30]);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(props.onSpinEnd).toHaveBeenCalledTimes(1);
  });
});

describe('SpinWheel stopping', () => {
  it('still reports the stop once if the transition never ends (e.g. a hidden tab)', async () => {
    const onSpinEnd = vi.fn();
    render(
      <SpinWheel
        slices={slices}
        rotation={1845}
        spinning
        durationMs={50}
        label="Wheel"
        onSpinEnd={onSpinEnd}
      />,
    );
    await vi.waitFor(() => expect(onSpinEnd).toHaveBeenCalledTimes(1), { timeout: 2000 });
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(onSpinEnd).toHaveBeenCalledTimes(1);
  });
});
