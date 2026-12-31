import { z } from 'zod';
import { Timestamp, Uuid } from './common.js';

export const CampaignStatus = z.enum(['draft', 'published', 'paused', 'ended']);
export type CampaignStatus = z.infer<typeof CampaignStatus>;

/**
 * Where a campaign stands now, by the server's clock at the request (plan: start and end are
 * enforced at request time). A published campaign is scheduled before its start and ended once its
 * end has passed, with no background job needed; a draft stays a draft whatever its dates.
 */
export const CampaignPhase = z.enum(['draft', 'scheduled', 'live', 'paused', 'ended']);
export type CampaignPhase = z.infer<typeof CampaignPhase>;

/** The pilot's three chance games (plan R1): G01, G02 and G04. */
export const GameType = z.enum(['spin-win', 'scratch-win', 'mystery-box']);
export type GameType = z.infer<typeof GameType>;

/** Odds are integer basis points: 10,000 = 100%. */
export const TOTAL_BASIS_POINTS = 10_000;

/**
 * Money is in minor units of the business's currency (paise for INR), as whole numbers. A prize's
 * cost to the business is at most 1,00,000 rupees; a campaign's prize budget is 1 rupee to
 * 1 crore rupees (QB-111).
 */
export const PRIZE_COST_MAX_MINOR = 10_000_000;
export const PRIZE_BUDGET_MIN_MINOR = 100;
export const PRIZE_BUDGET_MAX_MINOR = 1_000_000_000;

const SliceId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, 'Use lower-case letters, digits and hyphens');
const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a #RRGGBB colour');

const SliceFields = {
  id: SliceId,
  label: z.string().trim().min(1).max(40),
  /** Announced to screen readers when the wheel stops. */
  accessibleLabel: z.string().trim().min(1).max(120),
  color: HexColor,
  weightBasisPoints: z.int().min(0).max(TOTAL_BASIS_POINTS),
};

export const PrizeInput = z
  .object({
    name: z.string().trim().min(1).max(80),
    /** Simulated stock for demo campaigns. */
    stock: z.int().min(0).max(1_000_000),
    /** What one of these prizes costs the business, in minor units. Needed when there is a budget. */
    unitCostMinor: z.int().min(0).max(PRIZE_COST_MAX_MINOR).nullable().optional(),
  })
  .meta({ id: 'PrizeInput' });
export type PrizeInput = z.infer<typeof PrizeInput>;

/** How long the wheel spins when a campaign does not set it. */
export const DEFAULT_SPIN_DURATION_MS = 4000;

/** How the dashboard describes a wheel: prizes are written inline on their slices. */
export const SpinWinSetup = z
  .object({
    slices: z
      .array(z.object({ ...SliceFields, prize: PrizeInput.nullable() }))
      .min(4)
      .max(12),
    /** Shown when the drawn prize has no stock left; must be a no-prize slice. */
    fallbackSliceId: SliceId,
    spinDurationMs: z.int().min(1500).max(8000).default(DEFAULT_SPIN_DURATION_MS),
  })
  .meta({ id: 'SpinWinSetup' });
export type SpinWinSetup = z.input<typeof SpinWinSetup>;

/** Share of a scratch card the customer scratches before the rest clears by itself (as @qbuzz/games). */
export const DEFAULT_REVEAL_PERCENT = 60;
/** Boxes a Mystery Box shows when a campaign does not say (as @qbuzz/games). */
export const DEFAULT_BOX_COUNT = 4;

/** One result of a Scratch & Win card or a Mystery Box: what is revealed, and its chance. */
const ResultFields = {
  id: SliceId,
  /** Shown when revealed, e.g. "Free filter coffee" or "Better luck next time". */
  label: z.string().trim().min(1).max(40),
  /** Announced to screen readers when revealed. */
  accessibleLabel: z.string().trim().min(1).max(120),
  weightBasisPoints: z.int().min(0).max(TOTAL_BASIS_POINTS),
};
const SetupResults = z
  .array(z.object({ ...ResultFields, prize: PrizeInput.nullable() }))
  .min(2)
  .max(12);

/** How the dashboard describes a scratch card: prizes are written inline on their results. */
export const ScratchWinSetup = z
  .object({
    results: SetupResults,
    /** Shown when the drawn prize has no stock left; must be a no-prize result. */
    fallbackResultId: SliceId,
    revealPercent: z.int().min(30).max(90).default(DEFAULT_REVEAL_PERCENT),
  })
  .meta({ id: 'ScratchWinSetup' });
export type ScratchWinSetup = z.input<typeof ScratchWinSetup>;

/** How the dashboard describes a Mystery Box. Which box is opened never changes the outcome. */
export const MysteryBoxSetup = z
  .object({
    results: SetupResults,
    fallbackResultId: SliceId,
    boxCount: z.int().min(3).max(8).default(DEFAULT_BOX_COUNT),
  })
  .meta({ id: 'MysteryBoxSetup' });
export type MysteryBoxSetup = z.input<typeof MysteryBoxSetup>;

/** Wheel styles a business can pick (canvas-approved designs). Odds and prizes never depend on it. */
export const WHEEL_STYLES = [
  'royal',
  'neon',
  'festive',
  'cosmic',
  'luxe',
  'classic',
  'brand',
] as const;
export const WheelStyle = z.enum(WHEEL_STYLES);

/** How shiny the wheel looks. Absent means glossy (the look campaigns had before this choice). */
export const WHEEL_SHINES = ['glossy', 'soft', 'flat'] as const;
export const WheelShine = z.enum(WHEEL_SHINES);
export type WheelShine = z.infer<typeof WheelShine>;
export type WheelStyle = z.infer<typeof WheelStyle>;

/**
 * Wheel style plus what happens around the spin. Customers who prefer reduced motion always get the
 * calm version. The brand style needs the business's three colours; they are kept when another
 * style is chosen, so switching back restores them. Requests and responses get separately named
 * copies for OpenAPI.
 */
function appearanceSchema(suffix: '' | 'Input') {
  const effects = z
    .object({
      lights: z.boolean(),
      confetti: z.boolean(),
      sound: z.boolean(),
      vibration: z.boolean(),
    })
    .meta({ id: `CelebrationEffects${suffix}` });
  const brand = z
    .object({
      /** Slices and frame. */
      main: HexColor,
      /** Every other slice. */
      second: HexColor,
      /** Lights, pointer and Spin buttons. */
      highlight: HexColor,
    })
    .meta({ id: `BrandColors${suffix}` });
  const appearance = z
    .object({ style: WheelStyle, effects, shine: WheelShine.optional(), brand: brand.optional() })
    .superRefine((value, context) => {
      if (value.style === 'brand' && value.brand === undefined) {
        context.addIssue({
          code: 'custom',
          path: ['brand'],
          message: 'Pick your three brand colours',
        });
      }
    })
    .meta({ id: `CampaignAppearance${suffix}` });
  return { effects, brand, appearance };
}
const appearanceOut = appearanceSchema('');
export const CelebrationEffects = appearanceOut.effects;
export type CelebrationEffects = z.infer<typeof CelebrationEffects>;
export const BrandColors = appearanceOut.brand;
export type BrandColors = z.infer<typeof BrandColors>;
export const CampaignAppearance = appearanceOut.appearance;
export type CampaignAppearance = z.infer<typeof CampaignAppearance>;
export const CampaignAppearanceInput = appearanceSchema('Input').appearance;

export const DEFAULT_APPEARANCE: CampaignAppearance = {
  style: 'classic',
  effects: { lights: true, confetti: true, sound: true, vibration: true },
};

/** Starting colours when a business first picks the brand style (from the approved design). */
export const DEFAULT_BRAND_COLORS: BrandColors = {
  main: '#0f766e',
  second: '#f97362',
  highlight: '#facc15',
};

export const CampaignPrize = z
  .object({
    id: Uuid,
    name: z.string(),
    stockTotal: z.int(),
    stockRemaining: z.int(),
    /** What one costs the business, in minor units; null when not given. */
    unitCostMinor: z.int().nullable(),
  })
  .meta({ id: 'CampaignPrize' });

/**
 * A campaign's prize budget and what its prizes have used so far. Once the next prize would go over
 * it, customers get the "no prize" result instead, as when stock runs out (QB-111).
 */
export const CampaignBudget = z
  .object({
    currency: z.string(),
    totalMinor: z.int(),
    /** The cost of every voucher issued, cancelled ones included (they do not give stock back). */
    spentMinor: z.int(),
    remainingMinor: z.int(),
  })
  .meta({ id: 'CampaignBudget' });
export type CampaignBudget = z.infer<typeof CampaignBudget>;
export type CampaignPrize = z.infer<typeof CampaignPrize>;

export const SpinWinSlice = z
  .object({ ...SliceFields, prizeId: Uuid.nullable() })
  .meta({ id: 'SpinWinSlice' });
export type SpinWinSlice = z.infer<typeof SpinWinSlice>;

export const GameResult = z
  .object({ ...ResultFields, prizeId: Uuid.nullable() })
  .meta({ id: 'GameResult' });
export type GameResult = z.infer<typeof GameResult>;

export const SpinWinGame = z
  .object({
    slices: z.array(SpinWinSlice),
    fallbackSliceId: z.string(),
    spinDurationMs: z.int(),
  })
  .meta({ id: 'SpinWinGame' });
export const ScratchWinGame = z
  .object({ results: z.array(GameResult), fallbackResultId: z.string(), revealPercent: z.int() })
  .meta({ id: 'ScratchWinGame' });
export const MysteryBoxGame = z
  .object({ results: z.array(GameResult), fallbackResultId: z.string(), boxCount: z.int() })
  .meta({ id: 'MysteryBoxGame' });

const CampaignFields = {
  id: Uuid,
  tenantId: Uuid,
  locationId: Uuid,
  name: z.string(),
  status: CampaignStatus,
  phase: CampaignPhase,
  /** Demo campaigns use simulated stock and never issue real rewards. */
  demoMode: z.boolean(),
  startsAt: Timestamp.nullable(),
  endsAt: Timestamp.nullable(),
  publishedAt: Timestamp.nullable(),
  endedAt: Timestamp.nullable(),
  prizes: z.array(CampaignPrize),
  /** Null: no budget, prizes are limited by their stock only. */
  budget: CampaignBudget.nullable(),
  appearance: CampaignAppearance,
  stats: z.object({ plays: z.int(), wins: z.int() }),
  version: z.int(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
};

/** A campaign plays one game; its settings sit under that game's name (spinWin, scratchWin, mysteryBox). */
export const Campaign = z
  .discriminatedUnion('gameType', [
    z
      .object({ ...CampaignFields, gameType: z.literal('spin-win'), spinWin: SpinWinGame })
      .meta({ id: 'SpinWinCampaign' }),
    z
      .object({ ...CampaignFields, gameType: z.literal('scratch-win'), scratchWin: ScratchWinGame })
      .meta({ id: 'ScratchWinCampaign' }),
    z
      .object({ ...CampaignFields, gameType: z.literal('mystery-box'), mysteryBox: MysteryBoxGame })
      .meta({ id: 'MysteryBoxCampaign' }),
  ])
  .meta({ id: 'Campaign' });
export type Campaign = z.infer<typeof Campaign>;

const Window = {
  startsAt: Timestamp.nullable().optional(),
  endsAt: Timestamp.nullable().optional(),
};

/** The most the prizes may cost in all, in minor units; null or left out: no budget. */
const PrizeBudget = z.int().min(PRIZE_BUDGET_MIN_MINOR).max(PRIZE_BUDGET_MAX_MINOR).nullable();

const CreateFields = {
  name: z.string().trim().min(2).max(120),
  locationId: Uuid,
  prizeBudgetMinor: PrizeBudget.optional(),
  /** Defaults to QBUZZ Classic with every effect on. */
  appearance: CampaignAppearanceInput.optional(),
  ...Window,
};

/** Send the game's settings under its name, matching gameType. */
export const CreateCampaignRequest = z
  .discriminatedUnion('gameType', [
    z
      .object({ ...CreateFields, gameType: z.literal('spin-win'), spinWin: SpinWinSetup })
      .meta({ id: 'CreateSpinWinCampaign' }),
    z
      .object({ ...CreateFields, gameType: z.literal('scratch-win'), scratchWin: ScratchWinSetup })
      .meta({ id: 'CreateScratchWinCampaign' }),
    z
      .object({ ...CreateFields, gameType: z.literal('mystery-box'), mysteryBox: MysteryBoxSetup })
      .meta({ id: 'CreateMysteryBoxCampaign' }),
  ])
  .meta({ id: 'CreateCampaignRequest' });
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequest>;

/**
 * Drafts only. Sending the game's settings (under the campaign's own game) replaces them and their
 * prizes; the game itself cannot change.
 */
export const UpdateCampaignRequest = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    locationId: Uuid.optional(),
    /** null removes the budget. */
    prizeBudgetMinor: PrizeBudget.optional(),
    spinWin: SpinWinSetup.optional(),
    scratchWin: ScratchWinSetup.optional(),
    mysteryBox: MysteryBoxSetup.optional(),
    ...Window,
  })
  .meta({ id: 'UpdateCampaignRequest' });
export type UpdateCampaignRequest = z.infer<typeof UpdateCampaignRequest>;

export const CampaignAction = z.enum(['publish', 'pause', 'resume', 'end']);
export type CampaignAction = z.infer<typeof CampaignAction>;

export const CampaignTransitionRequest = z
  .object({ action: CampaignAction })
  .meta({ id: 'CampaignTransitionRequest' });

export const CampaignParams = z.object({ tenantId: Uuid, campaignId: Uuid });

export const CampaignListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(200).optional(),
  status: CampaignStatus.optional(),
  locationId: Uuid.optional(),
});

// ── QR codes ──────────────────────────────────────────────────────────────────────────────────

export const QrCodeStatus = z.enum(['active', 'disabled']);
export type QrCodeStatus = z.infer<typeof QrCodeStatus>;

export const QrCode = z
  .object({
    id: Uuid,
    tenantId: Uuid,
    campaignId: Uuid,
    locationId: Uuid,
    /** Opaque code; the public URL is `<customer app>/q/<code>`. */
    code: z.string(),
    label: z.string(),
    status: QrCodeStatus,
    version: z.int(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .meta({ id: 'QrCode' });
export type QrCode = z.infer<typeof QrCode>;

export const CreateQrCodeRequest = z
  .object({ label: z.string().trim().min(1).max(80) })
  .meta({ id: 'CreateQrCodeRequest' });

export const UpdateQrCodeRequest = z
  .object({ status: QrCodeStatus })
  .meta({ id: 'UpdateQrCodeRequest' });

export const QrCodeParams = z.object({ tenantId: Uuid, campaignId: Uuid, qrCodeId: Uuid });
