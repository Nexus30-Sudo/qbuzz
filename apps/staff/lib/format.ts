import { VOUCHER_CODE_ALPHABET, VOUCHER_CODE_LENGTH } from '@qbuzz/contracts';

/**
 * What the code box shows while someone types: upper case, letters people mistake for digits read
 * as those digits (I and L as 1, O as 0, as the server does), dashes every four characters.
 * Characters that can never be in a code are dropped.
 */
export function formatCodeInput(raw: string): string {
  const characters = raw
    .toUpperCase()
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
    .split('')
    .filter((character) => VOUCHER_CODE_ALPHABET.includes(character) || character === 'U')
    .slice(0, VOUCHER_CODE_LENGTH)
    .join('');
  return characters.match(/.{1,4}/g)?.join('-') ?? '';
}

function dayKey(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(at);
}

/** "4:05 pm" in the branch's time zone. */
export function timeLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/** "26 Dec 2026" in the branch's time zone. */
export function dateLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

/** The last day a voucher can be used: expiresAt is the first instant it no longer can. */
export function lastValidDay(expiresAt: string, timeZone: string): string {
  return dateLabel(new Date(Date.parse(expiresAt) - 1).toISOString(), timeZone);
}

export function isToday(iso: string, timeZone: string, now: Date = new Date()): boolean {
  return dayKey(new Date(iso), timeZone) === dayKey(now, timeZone);
}

/** "Today, 4:05 pm" or "22 Dec, 4:05 pm". */
export function momentLabel(iso: string, timeZone: string, now: Date = new Date()): string {
  const time = timeLabel(iso, timeZone);
  if (isToday(iso, timeZone, now)) return `Today, ${time}`;
  const day = new Intl.DateTimeFormat('en-IN', { timeZone, day: 'numeric', month: 'short' }).format(
    new Date(iso),
  );
  return `${day}, ${time}`;
}

/** Heading for a day of history: "Today", "Yesterday" or "Wed, 23 Dec". */
export function dayHeading(iso: string, timeZone: string, now: Date = new Date()): string {
  if (isToday(iso, timeZone, now)) return 'Today';
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (dayKey(new Date(iso), timeZone) === dayKey(yesterday, timeZone)) return 'Yesterday';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

export function dayOf(iso: string, timeZone: string): string {
  return dayKey(new Date(iso), timeZone);
}

/** First name for greetings and "by Priya". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts.at(-1)?.[0] ?? ''}` : name.slice(0, 2);
  return letters.toUpperCase();
}

export const UNDO_REASONS = [
  'Scanned the wrong phone',
  'Customer changed their mind',
  'Reward was not given',
  'Something else',
] as const;
export type UndoReason = (typeof UNDO_REASONS)[number];

/** The reason sent to the server: the choice, plus any details (needed for "Something else"). */
export function undoReason(choice: UndoReason, details: string): string | null {
  const extra = details.trim();
  if (choice === 'Something else') return extra.length >= 3 ? extra.slice(0, 300) : null;
  return (extra.length > 0 ? `${choice}: ${extra}` : choice).slice(0, 300);
}
