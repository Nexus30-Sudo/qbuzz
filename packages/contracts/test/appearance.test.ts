import { describe, expect, it } from 'vitest';
import { CampaignAppearanceInput, DEFAULT_BRAND_COLORS } from '../src/campaigns.js';

const effects = { lights: true, confetti: true, sound: true, vibration: true };

describe('campaign appearance', () => {
  it('needs the three brand colours only for the brand style', () => {
    expect(CampaignAppearanceInput.safeParse({ style: 'brand', effects }).success).toBe(false);
    expect(
      CampaignAppearanceInput.safeParse({ style: 'brand', effects, brand: DEFAULT_BRAND_COLORS })
        .success,
    ).toBe(true);
    expect(CampaignAppearanceInput.safeParse({ style: 'royal', effects }).success).toBe(true);
  });

  it('accepts colours written as #rrggbb, in either case, and nothing else', () => {
    const withMain = (main: string) =>
      CampaignAppearanceInput.safeParse({
        style: 'brand',
        effects,
        brand: { ...DEFAULT_BRAND_COLORS, main },
      }).success;
    expect(withMain('#0F766E')).toBe(true);
    expect(withMain('teal')).toBe(false);
    expect(withMain('#0f766')).toBe(false);
    expect(withMain('#0f766e80')).toBe(false);
  });

  it('takes glossy, soft or flat as the shine, and nothing else', () => {
    const withShine = (shine: string) =>
      CampaignAppearanceInput.safeParse({ style: 'neon', effects, shine }).success;
    expect(withShine('glossy')).toBe(true);
    expect(withShine('soft')).toBe(true);
    expect(withShine('flat')).toBe(true);
    expect(withShine('sparkly')).toBe(false);
  });
});
