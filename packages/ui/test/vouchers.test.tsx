import type { CampaignAppearance, CustomerVoucher } from '@qbuzz/contracts';
import { WHEEL_STYLES } from '@qbuzz/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import jsQR from 'jsqr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  contrastRatio,
  lastValidDay,
  momentLabel,
  PREVIEW_BRAND_COLORS,
  qrMatrix,
  qrPath,
  RewardStage,
  stageThemeFor,
  ticketColors,
  VoucherList,
  VouchersStage,
  VoucherTicket,
} from '../src/spin-wheel';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-27T10:35:00.000Z'); // 27 Dec, 4:05 pm in Kolkata

const issued: CustomerVoucher = {
  code: '7Q2M-9XKD-4TWP',
  prizeName: 'Free filter coffee',
  status: 'issued',
  issuedAt: '2026-12-26T12:00:00.000Z',
  // First instant it is no longer valid: midnight in Kolkata after 25 Jan.
  expiresAt: '2027-01-25T18:30:00.000Z',
  redeemedAt: null,
  cancelledAt: null,
  demo: true,
};
const redeemed: CustomerVoucher = {
  ...issued,
  code: null,
  prizeName: '10% off your bill',
  status: 'redeemed',
  redeemedAt: '2026-12-27T10:35:00.000Z',
};
const expired: CustomerVoucher = {
  ...issued,
  code: null,
  prizeName: 'Free cookie',
  status: 'expired',
  expiresAt: '2026-12-12T18:30:00.000Z',
};
const cancelled: CustomerVoucher = {
  ...issued,
  code: null,
  prizeName: 'Free vada',
  status: 'cancelled',
  cancelledAt: '2026-12-27T05:00:00.000Z',
};

const appearance: CampaignAppearance = {
  style: 'royal',
  effects: { lights: true, confetti: true, sound: true, vibration: true },
};
const slices = [
  { id: 'coffee', label: 'Coffee', oddsPercent: 50 },
  { id: 'try', label: 'Try again', oddsPercent: 50 },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

async function noViolations(container: HTMLElement) {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}

describe('voucher dates', () => {
  it("shows the last valid day and times in the branch's time zone", () => {
    expect(lastValidDay(issued, ZONE)).toBe('25 Jan 2027');
    expect(momentLabel('2026-12-27T10:35:00.000Z', ZONE, NOW)).toBe('today, 4:05 pm');
    expect(momentLabel('2026-12-22T10:35:00.000Z', ZONE, NOW)).toBe('22 Dec, 4:05 pm');
  });
});

describe('voucher QR code', () => {
  it('draws exactly the dark modules, and our scanner reads the code back', () => {
    const matrix = qrMatrix(issued.code ?? '');
    const dark = matrix.flat().filter(Boolean).length;
    expect(qrPath(matrix).match(/M/g)).toHaveLength(dark);

    // Paint it as the ticket does (dark on white, a quiet zone) and decode it like the staff app.
    const scale = 6;
    const margin = 3;
    const side = (matrix.length + margin * 2) * scale;
    const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
    matrix.forEach((cells, row) =>
      cells.forEach((on, column) => {
        if (!on) return;
        for (let y = 0; y < scale; y += 1) {
          for (let x = 0; x < scale; x += 1) {
            const offset =
              (((row + margin) * scale + y) * side + (column + margin) * scale + x) * 4;
            pixels[offset] = 20;
            pixels[offset + 1] = 18;
            pixels[offset + 2] = 28;
          }
        }
      }),
    );
    expect(jsQR(pixels, side, side)?.data).toBe('7Q2M-9XKD-4TWP');
  });
});

describe('ticket colours', () => {
  const styles = WHEEL_STYLES.map((style) =>
    style === 'brand' ? stageThemeFor(style, PREVIEW_BRAND_COLORS) : stageThemeFor(style),
  );

  it('keep words, the demo pill and the QR code readable in every style', () => {
    for (const stage of styles) {
      const colors = ticketColors(stage);
      for (const stop of colors.background.match(/#[0-9a-f]{6}/gi) ?? []) {
        expect(contrastRatio(colors.text, stop)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(colors.pillText, colors.pillBackground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.qrDark, '#ffffff')).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('VoucherTicket', () => {
  it('shows the QR code, the code and how to use it, and copies the code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    const { container } = render(
      <VoucherTicket
        voucher={issued}
        businessName="Demo Cafe"
        timeZone={ZONE}
        stage={stageThemeFor('royal')}
        now={NOW}
      />,
    );
    expect(screen.getByRole('img', { name: 'QR code for voucher 7Q2M-9XKD-4TWP' })).toBeTruthy();
    expect(screen.getByText('7Q2M-9XKD-4TWP')).toBeTruthy();
    expect(screen.getByText('Demo · practice only')).toBeTruthy();
    expect(screen.getByText('Show this at the counter')).toBeTruthy();
    expect(container.textContent).toContain('Valid until 25 Jan 2027');
    expect(container.textContent).toContain('One use, at any Demo Cafe branch');
    await userEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    expect(writeText).toHaveBeenCalledWith('7Q2M-9XKD-4TWP');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Code copied');
    await noViolations(container);
  });

  it('hides the code once the voucher is used or expired, and keeps a record', () => {
    const { rerender, container } = render(
      <VoucherTicket
        voucher={redeemed}
        businessName="Demo Cafe"
        timeZone={ZONE}
        stage={stageThemeFor('neon')}
        now={NOW}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Redeemed')).toBeTruthy();
    expect(screen.getByText('Used today, 4:05 pm')).toBeTruthy();
    rerender(
      <VoucherTicket
        voucher={expired}
        businessName="Demo Cafe"
        timeZone={ZONE}
        stage={stageThemeFor('neon')}
        now={NOW}
      />,
    );
    expect(screen.getByText('Expired')).toBeTruthy();
    expect(screen.getByText('Its last day was 12 Dec 2026')).toBeTruthy();
    expect(container.textContent).not.toContain('7Q2M');
  });

  it('says plainly when the business cancelled a voucher, and shows no code', async () => {
    const { container } = render(
      <VoucherTicket
        voucher={cancelled}
        businessName="Demo Cafe"
        timeZone={ZONE}
        stage={stageThemeFor('royal')}
        now={NOW}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.getByText('Demo Cafe cancelled this voucher on 27 Dec.')).toBeTruthy();
    expect(screen.getByText('Questions? Ask at the counter.')).toBeTruthy();
    expect(container.textContent).not.toContain('7Q2M');
    await noViolations(container);
  });
});

describe('VoucherList', () => {
  it('offers Show code for usable vouchers and lists used, expired and cancelled ones as a record', async () => {
    const onShow = vi.fn();
    const { container } = render(
      <VoucherList
        vouchers={[issued, redeemed, expired, cancelled]}
        timeZone={ZONE}
        stage={stageThemeFor('royal')}
        onShow={onShow}
        now={NOW}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Show code for Free filter coffee' }));
    expect(onShow).toHaveBeenCalledWith(0);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByText('Redeemed today, 4:05 pm')).toBeTruthy();
    expect(screen.getByText('Used')).toBeTruthy();
    expect(screen.getByText('Expired 12 Dec 2026')).toBeTruthy();
    expect(screen.getByText('Cancelled 27 Dec')).toBeTruthy();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    await noViolations(container);
  });
});

describe('RewardStage', () => {
  it('celebrates a win with the voucher, and offers the full list when there are others', async () => {
    const onShowAll = vi.fn();
    const { container } = render(
      <RewardStage
        appearance={appearance}
        businessLine="Demo Cafe · Gandhipuram"
        businessName="Demo Cafe"
        campaignName="Margazhi Spin"
        timeZone={ZONE}
        slices={slices}
        voucher={issued}
        variant="won"
        otherVouchers={2}
        onShowAll={onShowAll}
        now={NOW}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'You won' })).toBeTruthy();
    expect(screen.getByText('Free filter coffee')).toBeTruthy();
    expect(screen.getByText('Margazhi Spin')).toBeTruthy();
    expect(screen.getByText(/It stays on this page/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'All your vouchers (3)' }));
    expect(onShowAll).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Chances & rules' })).toBeTruthy();
    await noViolations(container);
  });

  it('no longer says "You won" once the business has cancelled the voucher', () => {
    render(
      <RewardStage
        appearance={appearance}
        businessLine="Demo Cafe · Gandhipuram"
        businessName="Demo Cafe"
        campaignName="Margazhi Spin"
        timeZone={ZONE}
        slices={slices}
        voucher={cancelled}
        variant="won"
        now={NOW}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Your voucher' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'You won' })).toBeNull();
    expect(screen.getByText('Demo Cafe cancelled this voucher on 27 Dec.')).toBeTruthy();
  });

  it('opened from the list: says "Your voucher", goes back, and moves focus to its heading', async () => {
    const onBack = vi.fn();
    render(
      <RewardStage
        appearance={appearance}
        businessLine="Demo Cafe · Gandhipuram"
        businessName="Demo Cafe"
        campaignName="Margazhi Spin"
        timeZone={ZONE}
        slices={slices}
        voucher={issued}
        variant="saved"
        onBack={onBack}
        focusHeading
        now={NOW}
      />,
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'Your voucher' });
    expect(document.activeElement).toBe(heading);
    await userEvent.click(screen.getByRole('button', { name: 'Your vouchers' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('VouchersStage', () => {
  const base = {
    appearance,
    businessLine: 'Demo Cafe · Gandhipuram',
    campaignName: 'Margazhi Spin',
    timeZone: ZONE,
    slices,
    vouchers: [issued, redeemed],
    now: NOW,
  };

  it("offers today's spin above the phone's vouchers", async () => {
    const onSpin = vi.fn();
    const onShow = vi.fn();
    const { container } = render(
      <VouchersStage {...base} spin={{ state: 'ready' }} onSpin={onSpin} onShow={onShow} />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Margazhi Spin' })).toBeTruthy();
    expect(screen.getByText('One spin a day. Today’s spin is ready.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Spin the wheel' }));
    expect(onSpin).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 2, name: 'Your vouchers' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Show code for Free filter coffee' }));
    expect(onShow).toHaveBeenCalledWith(0);
    await noViolations(container);
  });

  it('says when today’s spin is used or the campaign is closed, with no Spin button', () => {
    const { rerender } = render(
      <VouchersStage {...base} spin={{ state: 'used' }} onSpin={vi.fn()} onShow={vi.fn()} />,
    );
    expect(screen.getByText('You have used today’s spin. Come back tomorrow.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Spin the wheel' })).toBeNull();
    rerender(
      <VouchersStage
        {...base}
        spin={{ state: 'closed', message: 'This campaign has ended. Thanks for playing!' }}
        onSpin={vi.fn()}
        onShow={vi.fn()}
      />,
    );
    expect(screen.getByText('This campaign has ended. Thanks for playing!')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Spin the wheel' })).toBeNull();
  });
});
