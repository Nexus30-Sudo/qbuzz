import { WHEEL_STYLES, type CampaignAppearance } from '@qbuzz/contracts';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  boxColumns,
  boxPalette,
  BoxStage,
  boxThemeFor,
  CLEAR_MS,
  createScratchGrid,
  faceTitleSize,
  markStroke,
  OPEN_MS,
  scratchedCentres,
  scratchedShare,
  ScratchStage,
  scratchThemeFor,
  type BoxStageProps,
  type ScratchStageProps,
} from '../src/games';
import { contrastRatio, GAME_COPY, PREVIEW_BRAND_COLORS, VouchersStage } from '../src/spin-wheel';

const results = [
  { id: 'coffee', label: 'Free filter coffee', oddsPercent: 20 },
  { id: 'ten-off', label: '10% off', oddsPercent: 30 },
  { id: 'none', label: 'Better luck next time', oddsPercent: 50 },
];
const effects: CampaignAppearance['effects'] = {
  lights: true,
  confetti: true,
  sound: true,
  vibration: true,
};
const win = { isPrize: true, title: 'Free filter coffee', note: '' };
const blank = {
  isPrize: false,
  title: 'Better luck next time',
  note: 'Come back tomorrow for another card.',
};

beforeEach(() => {
  // jsdom has no canvas: the card is drawn nowhere, but scratching and revealing still work.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('scratch progress', () => {
  it('counts the scratched share of the card on a grid', () => {
    const grid = createScratchGrid(10, 10);
    expect(scratchedShare(grid)).toBe(0);
    // A stroke along the middle, as wide as a fifth of the card: the middle two rows.
    markStroke(grid, 100, 100, { x: 0, y: 50 }, { x: 100, y: 50 }, 10);
    expect(scratchedShare(grid)).toBeCloseTo(0.2);
    expect(scratchedCentres(grid, 100, 100)).toHaveLength(20);
    markStroke(grid, 100, 100, { x: 50, y: 50 }, { x: 50, y: 50 }, 200);
    expect(scratchedShare(grid)).toBe(1);
  });

  it('ignores a card that has no size yet', () => {
    const grid = createScratchGrid();
    markStroke(grid, 0, 0, { x: 0, y: 0 }, { x: 10, y: 10 }, 20);
    expect(scratchedShare(grid)).toBe(0);
  });

  it('shrinks long prize names to fit the card', () => {
    expect(faceTitleSize('Free filter coffee')).toBe(34);
    expect(faceTitleSize('Two free masala dosas and a coffee')).toBe(27);
    expect(faceTitleSize('A free family pack of sweets for the festival season')).toBe(21);
  });
});

describe('game colours', () => {
  const brandSets = [
    PREVIEW_BRAND_COLORS,
    { main: '#ffe600', second: '#ffffff', highlight: '#00e5ff' },
    { main: '#000000', second: '#111111', highlight: '#222222' },
  ];
  const themes = WHEEL_STYLES.flatMap((style) =>
    style === 'brand'
      ? brandSets.map((brand) => ({
          scratch: scratchThemeFor(style, brand),
          box: boxThemeFor(style, brand),
        }))
      : [{ scratch: scratchThemeFor(style), box: boxThemeFor(style) }],
  );

  it('keep the result, the cover label and the prize badge readable in every style', () => {
    for (const { scratch, box } of themes) {
      for (const face of [scratch, box.face]) {
        for (const stop of face.surface.match(/#[0-9a-f]{6}/gi) ?? []) {
          expect(contrastRatio(face.text, stop)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrastRatio(face.badge[1], face.badge[0])).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(scratch.label[1], scratch.label[0])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('lay boxes out on one screen and alternate their colours like a chessboard', () => {
    expect([3, 4, 5, 6, 7, 8].map(boxColumns)).toEqual([3, 2, 3, 3, 4, 4]);
    expect([0, 1, 2, 3].map((index) => boxPalette(index, 2))).toEqual([0, 1, 1, 0]);
    expect([0, 1, 2, 3, 4, 5].map((index) => boxPalette(index, 3))).toEqual([0, 1, 0, 1, 0, 1]);
  });
});

function scratch(overrides: Partial<ScratchStageProps> = {}) {
  const props: ScratchStageProps = {
    appearance: { style: 'royal', effects },
    businessLine: 'Demo Cafe · Pollachi',
    title: 'Margazhi Scratch',
    results,
    revealPercent: 60,
    result: null,
    canPlay: true,
    busy: false,
    onPlay: vi.fn(),
    onRevealed: vi.fn(),
    prizeAction: { label: 'Show my voucher', onClick: vi.fn() },
    ...overrides,
  };
  return { props, ...render(<ScratchStage {...props} />) };
}

describe('ScratchStage', () => {
  it('invites the customer to scratch, with a tap alternative and no accessibility violations', async () => {
    const { container } = scratch();
    expect(screen.getByRole('heading', { level: 1, name: 'Margazhi Scratch' })).toBeTruthy();
    expect(screen.getByText('Scratch with your finger. The rest clears by itself.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reveal it all' })).toBeTruthy();
    expect(screen.getByText('1 free card today')).toBeTruthy();
    expect(screen.getByRole('group', { name: /Scratch card/ })).toBeTruthy();
    const found = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(found.violations.map((violation) => violation.id)).toEqual([]);
  });

  it('asks the server on the first touch of the card, and only once while it answers', () => {
    const { props, rerender } = scratch();
    const canvas = document.querySelector('canvas');
    expect(canvas).not.toBeNull();
    fireEvent.pointerDown(canvas as HTMLCanvasElement, { pointerId: 1, clientX: 20, clientY: 20 });
    expect(props.onPlay).toHaveBeenCalledTimes(1);
    rerender(<ScratchStage {...props} busy />);
    fireEvent.pointerUp(canvas as HTMLCanvasElement, { pointerId: 1 });
    fireEvent.pointerDown(canvas as HTMLCanvasElement, { pointerId: 2, clientX: 30, clientY: 30 });
    expect(props.onPlay).toHaveBeenCalledTimes(1);
  });

  it('reveals the whole card with one tap once the result is known, then offers the voucher', () => {
    vi.useFakeTimers();
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const { props, rerender } = scratch();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal it all' }));
    expect(props.onPlay).toHaveBeenCalledTimes(1);
    rerender(<ScratchStage {...props} busy />);
    rerender(<ScratchStage {...props} result={win} />);
    expect(screen.getByRole('status').textContent).toBe('Revealing your card…');
    act(() => {
      vi.advanceTimersByTime(CLEAR_MS + 200);
    });
    expect(screen.getByRole('heading', { level: 1, name: 'You won' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('You won Free filter coffee.');
    expect(document.querySelector('canvas')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reveal it all' })).toBeNull();
    expect(props.onRevealed).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith([30, 50, 30]);
    fireEvent.click(screen.getByRole('button', { name: 'Show my voucher' }));
    expect(props.prizeAction?.onClick).toHaveBeenCalledTimes(1);
  });

  it('shows an earlier visit’s card already scratched, with no cover', () => {
    scratch({ result: blank, revealed: true });
    expect(document.querySelector('canvas')).toBeNull();
    expect(screen.getByText('No prize this time')).toBeTruthy();
    expect(screen.getByText('Come back tomorrow for another card.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show my voucher' })).toBeNull();
    expect(screen.queryByText('1 free card today')).toBeNull();
  });

  it('cannot be scratched while the campaign is not open', () => {
    const { props } = scratch({ canPlay: false, children: <p>Not open right now</p> });
    expect(screen.queryByRole('button', { name: 'Reveal it all' })).toBeNull();
    fireEvent.pointerDown(document.querySelector('canvas') as HTMLCanvasElement, {
      pointerId: 1,
    });
    expect(props.onPlay).not.toHaveBeenCalled();
    expect(screen.getByText('Not open right now')).toBeTruthy();
  });

  it('lists the chances and the scratch card rules', async () => {
    scratch();
    await userEvent.click(screen.getByRole('button', { name: 'Chances & rules' }));
    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(dialog.textContent).toContain('Better luck next time');
    expect(dialog.textContent).toContain('scratching only shows it');
  });
});

function boxes(overrides: Partial<BoxStageProps> = {}) {
  const props: BoxStageProps = {
    appearance: { style: 'royal', effects },
    businessLine: 'Demo Cafe · Pollachi',
    title: 'Margazhi Surprise',
    results,
    boxCount: 4,
    result: null,
    canPlay: true,
    busy: false,
    onPick: vi.fn(),
    onOpened: vi.fn(),
    prizeAction: { label: 'Show my voucher', onClick: vi.fn() },
    ...overrides,
  };
  return { props, ...render(<BoxStage {...props} />) };
}

describe('BoxStage', () => {
  it('shows every box, says each has the same chances, with no accessibility violations', async () => {
    const { container } = boxes({ boxCount: 6 });
    expect(screen.getAllByRole('button', { name: /^Open box/ })).toHaveLength(6);
    expect(screen.getByText('Every box has the same chances')).toBeTruthy();
    expect(screen.getByText('Pick a box. What’s inside is yours.')).toBeTruthy();
    const found = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(found.violations.map((violation) => violation.id)).toEqual([]);
  });

  it('sends the box tapped, locks the others, and opens only that box', () => {
    vi.useFakeTimers();
    const { props, rerender } = boxes();
    fireEvent.click(screen.getByRole('button', { name: 'Open box 2' }));
    expect(props.onPick).toHaveBeenCalledWith(1);
    rerender(<BoxStage {...props} busy />);
    for (const button of screen.getAllByRole('button', { name: /^Open box/ })) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.getByRole('status').textContent).toBe('Opening your box…');
    rerender(<BoxStage {...props} result={win} />);
    expect(screen.queryAllByRole('button', { name: /^Open box/ })).toHaveLength(0);
    expect(screen.getByRole('img', { name: 'Your box is open: Free filter coffee' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'You won' })).toBeTruthy();
    expect(props.onOpened).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(OPEN_MS);
    });
    expect(props.onOpened).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Show my voucher' }));
    expect(props.prizeAction?.onClick).toHaveBeenCalledTimes(1);
  });

  it('gives the boxes back when the server could not answer', () => {
    const { props, rerender } = boxes();
    fireEvent.click(screen.getByRole('button', { name: 'Open box 1' }));
    rerender(<BoxStage {...props} busy />);
    rerender(<BoxStage {...props} busy={false} />);
    const buttons = screen.getAllByRole('button', { name: /^Open box/ });
    expect(buttons.every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
  });

  it('shows an earlier visit’s box open at once, without celebrating again', () => {
    vi.useFakeTimers();
    const { props } = boxes({ opened: true, choice: 3, result: blank });
    expect(screen.queryAllByRole('button', { name: /^Open box/ })).toHaveLength(0);
    expect(
      screen.getByRole('img', { name: 'Your box is open: Better luck next time' }),
    ).toBeTruthy();
    expect(screen.getByText('Come back tomorrow for another card.')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(OPEN_MS * 2);
    });
    expect(props.onOpened).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('cannot be opened while the campaign is not open', () => {
    const { props } = boxes({ canPlay: false });
    fireEvent.click(screen.getByRole('button', { name: 'Open box 1' }));
    expect(props.onPick).not.toHaveBeenCalled();
    expect(screen.queryByText('1 free box today')).toBeNull();
  });
});

describe('VouchersStage for the new games', () => {
  it('speaks of today’s card, not a spin', () => {
    render(
      <VouchersStage
        appearance={{ style: 'classic', effects }}
        businessLine="Demo Cafe · Pollachi"
        campaignName="Margazhi Scratch"
        timeZone="Asia/Kolkata"
        slices={results}
        copy={GAME_COPY['scratch-win']}
        vouchers={[]}
        spin={{ state: 'ready' }}
        onSpin={vi.fn()}
        onShow={vi.fn()}
      />,
    );
    expect(screen.getByText('One card a day. Today’s card is ready.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Scratch today’s card' })).toBeTruthy();
  });
});
