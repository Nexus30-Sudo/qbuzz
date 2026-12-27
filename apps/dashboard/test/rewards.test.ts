import type { RedemptionExportRow, TenantVoucher } from '@qbuzz/contracts';
import { describe, expect, it } from 'vitest';
import {
  csvCell,
  formatCodeInput,
  momentLabel,
  periodRange,
  rangeLabel,
  redemptionRows,
  REDEMPTION_COLUMNS,
  shiftDay,
  toCsv,
  voucherRows,
  VOUCHER_COLUMNS,
} from '../lib/rewards';

const ZONE = 'Asia/Kolkata';
const branch = { id: '01a2b5a4-0000-7000-8000-000000000001', name: 'Gandhipuram', timeZone: ZONE };

describe('report periods', () => {
  it('end today and count whole days, across months and leap years', () => {
    expect(periodRange('today', '2026-12-27')).toEqual({ from: '2026-12-27', to: '2026-12-27' });
    expect(periodRange('last7', '2026-12-27')).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(periodRange('last7', '2027-01-03')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodRange('thisMonth', '2026-12-27')).toEqual({
      from: '2026-12-01',
      to: '2026-12-27',
    });
    expect(periodRange('lastMonth', '2027-01-05')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(periodRange('lastMonth', '2028-03-10')).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('read naturally in headings', () => {
    expect(rangeLabel('2026-12-27', '2026-12-27')).toBe('27 Dec 2026');
    expect(rangeLabel('2026-12-21', '2026-12-27')).toBe('21–27 Dec 2026');
    expect(rangeLabel('2026-11-28', '2026-12-04')).toBe('28 Nov – 4 Dec 2026');
    expect(rangeLabel('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027');
  });
});

describe('times', () => {
  it("say today and yesterday in the branch's time zone", () => {
    const now = new Date('2026-12-27T10:35:00Z'); // 4:05 pm in Kolkata
    expect(momentLabel('2026-12-27T10:35:00Z', ZONE, now)).toBe('today, 4:05 pm');
    // 18:00 UTC on the 26th is 11:30 pm that day in Kolkata; 18:30 UTC is midnight, the 27th.
    expect(momentLabel('2026-12-26T18:00:00Z', ZONE, now)).toBe('yesterday, 11:30 pm');
    expect(momentLabel('2026-12-26T18:30:00Z', ZONE, now)).toBe('today, 12:00 am');
    expect(momentLabel('2026-12-22T10:35:00Z', ZONE, now)).toBe('22 Dec, 4:05 pm');
  });
});

describe('voucher codes as typed', () => {
  it('group into fours, upper case, at most 12 characters', () => {
    expect(formatCodeInput('abcd efgh')).toBe('ABCD-EFGH');
    expect(formatCodeInput('7q2m-9xkd-4twp-extra')).toBe('7Q2M-9XKD-4TWP');
    expect(formatCodeInput('')).toBe('');
  });
});

describe('CSV', () => {
  it('quotes what needs quoting and keeps formulas as text', () => {
    expect(csvCell('Free filter coffee')).toBe('Free filter coffee');
    expect(csvCell('Coffee, large')).toBe('"Coffee, large"');
    expect(csvCell('Said "sorry"')).toBe('"Said ""sorry"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+91 98')).toBe("'+91 98");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('starts with a byte-order mark and ends lines with CRLF', () => {
    expect(
      toCsv([
        ['a', 'b'],
        ['சா', 'c'],
      ]),
    ).toBe('\uFEFFa,b\r\nசா,c\r\n');
  });

  it("lists redemptions in each branch's time zone, marking undone ones", () => {
    const base: RedemptionExportRow = {
      id: '01a2b5a4-0000-7000-8000-0000000000a1',
      redeemedAt: '2026-12-27T10:35:00.000Z',
      location: branch,
      prizeName: 'Free filter coffee',
      campaignName: 'Margazhi Spin',
      demo: true,
      redeemedBy: { name: 'Priya Raman' },
      status: 'completed',
      undo: null,
      voucher: {
        id: '01a2b5a4-0000-7000-8000-0000000000b1',
        wonAt: '2026-12-26T18:00:00.000Z',
        location: { ...branch, name: 'Pollachi' },
      },
    };
    const undone: RedemptionExportRow = {
      ...base,
      id: '01a2b5a4-0000-7000-8000-0000000000a2',
      status: 'voided',
      undo: {
        at: '2026-12-27T10:39:00.000Z',
        reason: 'Scanned the wrong phone',
        requestedBy: { name: 'Priya Raman' },
        approvedBy: { name: 'Arun Kumar' },
      },
    };
    const [header, kept, reversed] = redemptionRows([base, undone]);
    expect(header).toEqual([...REDEMPTION_COLUMNS]);
    expect(kept).toEqual([
      '2026-12-27',
      '16:05',
      'Gandhipuram',
      'Free filter coffee',
      'Margazhi Spin',
      'Priya Raman',
      'Redeemed',
      '',
      '',
      '',
      '',
      '',
      '2026-12-26',
      'Pollachi',
      'Yes',
      base.id,
      base.voucher.id,
    ]);
    expect(reversed?.slice(6, 12)).toEqual([
      'Undone',
      '2026-12-27',
      '16:09',
      'Scanned the wrong phone',
      'Priya Raman',
      'Arun Kumar',
    ]);
  });

  it('lists vouchers with their last valid day and what happened to them', () => {
    const voucher: TenantVoucher = {
      id: '01a2b5a4-0000-7000-8000-0000000000c1',
      prizeName: 'Free vada',
      campaign: { id: '01a2b5a4-0000-7000-8000-0000000000d1', name: 'Margazhi Spin' },
      demo: false,
      status: 'cancelled',
      wonAt: '2026-12-26T12:00:00.000Z',
      location: branch,
      // First instant it is no longer valid: midnight in Kolkata after 25 Jan.
      expiresAt: '2027-01-25T18:30:00.000Z',
      redeemed: null,
      cancelled: {
        at: '2026-12-27T05:00:00.000Z',
        by: { name: 'Arun Kumar' },
        reason: 'misuse',
        note: 'Posted on a coupon group',
      },
      version: 2,
    };
    const [header, row] = voucherRows([voucher]);
    expect(header).toEqual([...VOUCHER_COLUMNS]);
    expect(row).toEqual([
      '2026-12-26',
      '17:30',
      'Gandhipuram',
      'Free vada',
      'Margazhi Spin',
      'Cancelled',
      '2027-01-25',
      '',
      '',
      '',
      '',
      '2026-12-27',
      'Arun Kumar',
      'Shared online or misused',
      'Posted on a coupon group',
      'No',
      voucher.id,
    ]);
  });
});
