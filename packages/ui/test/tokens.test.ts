// @vitest-environment node
/**
 * WCAG 2.2 AA contrast guardrail for the design tokens (plan §10: accessible typography and
 * colours, no colour-only meaning). Fails if a token change makes a text pair unreadable.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const raw = new Map<string, string>();
for (const match of css.matchAll(/--(qb-[a-z0-9-]+):\s*([^;]+);/g)) {
  if (match[1] !== undefined && match[2] !== undefined) raw.set(match[1], match[2].trim());
}

function resolve(name: string, depth = 0): string {
  const value = raw.get(name);
  if (value === undefined) throw new Error(`Unknown token --${name}`);
  const alias = /^var\(--(qb-[a-z0-9-]+)\)$/.exec(value);
  if (alias?.[1] !== undefined) {
    if (depth > 5) throw new Error(`Alias loop at --${name}`);
    return resolve(alias[1], depth + 1);
  }
  return value;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  );
  const [r = 0, g = 0, b = 0] = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(resolve(foreground)), luminance(resolve(background))].sort(
    (a, b) => b - a,
  );
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** Every text-on-background pairing the components use. */
const TEXT_PAIRS: [string, string][] = [
  ['qb-ink', 'qb-canvas'],
  ['qb-ink', 'qb-surface'],
  ['qb-ink-muted', 'qb-surface'],
  ['qb-ink-muted', 'qb-canvas'],
  ['qb-ink-muted', 'qb-surface-sunken'],
  ['qb-ink-subtle', 'qb-surface'],
  ['qb-on-brand', 'qb-brand'],
  ['qb-on-brand', 'qb-brand-hover'],
  ['qb-brand-ink', 'qb-brand-soft'],
  ['qb-brand', 'qb-surface'],
  ['qb-on-accent', 'qb-accent'],
  ['qb-success-600', 'qb-success-50'],
  ['qb-warning-700', 'qb-warning-50'],
  ['qb-danger-600', 'qb-danger-50'],
  ['qb-info-600', 'qb-info-50'],
  ['qb-neutral-0', 'qb-danger-600'],
  ['qb-danger-600', 'qb-surface'],
];

describe('design token contrast', () => {
  it.each(TEXT_PAIRS)('%s on %s meets 4.5:1', (foreground, background) => {
    expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the focus ring visible against surfaces (3:1 for UI components)', () => {
    expect(contrast('qb-focus-ring', 'qb-surface')).toBeGreaterThanOrEqual(3);
    expect(contrast('qb-focus-ring', 'qb-canvas')).toBeGreaterThanOrEqual(3);
  });
});
