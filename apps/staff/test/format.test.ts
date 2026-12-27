import { normaliseVoucherCode } from '@qbuzz/contracts';
import { describe, expect, it } from 'vitest';
import {
  dayHeading,
  firstName,
  formatCodeInput,
  initials,
  lastValidDay,
  momentLabel,
  undoReason,
} from '../lib/format';

const ZONE = 'Asia/Kolkata';
const NOW = new Date('2026-12-27T10:35:00.000Z'); // 27 Dec, 4:05 pm in Kolkata

describe('the code box', () => {
  it('upper-cases, reads I, L and O as 1, 1 and 0, and adds dashes every four', () => {
    expect(formatCodeInput('7q2m')).toBe('7Q2M');
    expect(formatCodeInput('7q2m9')).toBe('7Q2M-9');
    expect(formatCodeInput('abcd efgh jkmn')).toBe('ABCD-EFGH-JKMN');
    expect(formatCodeInput('IL0O-')).toBe('1100');
  });

  it('drops anything that can never be in a code and stops at 12 characters', () => {
    expect(formatCodeInput('7Q2M_9XKD/4TWP!')).toBe('7Q2M-9XKD-4TWP');
    expect(formatCodeInput('7Q2M9XKD4TWPZZZZ')).toBe('7Q2M-9XKD-4TWP');
  });

  it('keeps U so a mistyped code is shown, and the check then refuses it', () => {
    const shown = formatCodeInput('ABCD-EFGH-JKMU');
    expect(shown).toBe('ABCD-EFGH-JKMU');
    expect(normaliseVoucherCode(shown)).toBeNull();
  });

  it('always produces something the server reads as the same code', () => {
    expect(normaliseVoucherCode(formatCodeInput('a2rs1rwdt5dg'))).toBe('A2RS1RWDT5DG');
  });
});

describe('dates and times at the branch', () => {
  it('says today, yesterday or the date', () => {
    expect(momentLabel('2026-12-27T10:35:00.000Z', ZONE, NOW)).toBe('Today, 4:05 pm');
    expect(momentLabel('2026-12-22T10:35:00.000Z', ZONE, NOW)).toBe('22 Dec, 4:05 pm');
    expect(dayHeading('2026-12-27T01:00:00.000Z', ZONE, NOW)).toBe('Today');
    expect(dayHeading('2026-12-26T01:00:00.000Z', ZONE, NOW)).toBe('Yesterday');
    expect(dayHeading('2026-12-23T01:00:00.000Z', ZONE, NOW)).toBe('Wed, 23 Dec');
  });

  it('shows the last day a voucher can be used, not the instant it stops', () => {
    expect(lastValidDay('2027-01-25T18:30:00.000Z', ZONE)).toBe('25 Jan 2027');
  });
});

describe('undo reasons', () => {
  it('sends the choice, with any details', () => {
    expect(undoReason('Scanned the wrong phone', '')).toBe('Scanned the wrong phone');
    expect(undoReason('Scanned the wrong phone', ' friend’s phone ')).toBe(
      'Scanned the wrong phone: friend’s phone',
    );
  });

  it('needs words for "Something else", and stays within the server’s 300 characters', () => {
    expect(undoReason('Something else', ' ok')).toBeNull();
    expect(undoReason('Something else', 'Till was closed')).toBe('Till was closed');
    expect(undoReason('Customer changed their mind', 'x'.repeat(400))).toHaveLength(300);
  });
});

describe('names', () => {
  it('uses the first name and two initials', () => {
    expect(firstName('Priya Raman')).toBe('Priya');
    expect(initials('Priya Raman')).toBe('PR');
    expect(initials('Arun')).toBe('AR');
  });
});
