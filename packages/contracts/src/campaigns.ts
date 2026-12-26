import { z } from 'zod';
import { Timestamp, Uuid } from './common.js';

export const CampaignStatus = z.enum(['draft', 'published', 'paused', 'ended']);
export type CampaignStatus = z.infer<typeof CampaignStatus>;

export const GameType = z.enum(['spin-win']);
export type GameType = z.infer<typeof GameType>;

/** Odds are integer basis points: 10,000 = 100%. */
export const TOTAL_BASIS_POINTS = 10_000;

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
  })
  .meta({ id: 'PrizeInput' });
export type PrizeInput = z.infer<typeof PrizeInput>;

/** How the dashboard describes a wheel: prizes are written inline on their slices. */
export const SpinWinSetup = z
  .object({
    slices: z
      .array(z.object({ ...SliceFields, prize: PrizeInput.nullable() }))
      .min(4)
      .max(12),
    /** Shown when the drawn prize has no stock left; must be a no-prize slice. */
    fallbackSliceId: SliceId,
    spinDurationMs: z.int().min(1500).max(8000).default(4000),
  })
  .meta({ id: 'SpinWinSetup' });
export type SpinWinSetup = z.input<typeof SpinWinSetup>;

export const CampaignPrize = z
  .object({
    id: Uuid,
    name: z.string(),
    stockTotal: z.int(),
    stockRemaining: z.int(),
  })
  .meta({ id: 'CampaignPrize' });
export type CampaignPrize = z.infer<typeof CampaignPrize>;

export const SpinWinSlice = z
  .object({ ...SliceFields, prizeId: Uuid.nullable() })
  .meta({ id: 'SpinWinSlice' });
export type SpinWinSlice = z.infer<typeof SpinWinSlice>;

export const Campaign = z
  .object({
    id: Uuid,
    tenantId: Uuid,
    locationId: Uuid,
    name: z.string(),
    gameType: GameType,
    status: CampaignStatus,
    /** Demo campaigns use simulated stock and never issue real rewards. */
    demoMode: z.boolean(),
    startsAt: Timestamp.nullable(),
    endsAt: Timestamp.nullable(),
    publishedAt: Timestamp.nullable(),
    endedAt: Timestamp.nullable(),
    spinWin: z.object({
      slices: z.array(SpinWinSlice),
      fallbackSliceId: z.string(),
      spinDurationMs: z.int(),
    }),
    prizes: z.array(CampaignPrize),
    stats: z.object({ plays: z.int(), wins: z.int() }),
    version: z.int(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .meta({ id: 'Campaign' });
export type Campaign = z.infer<typeof Campaign>;

const Window = {
  startsAt: Timestamp.nullable().optional(),
  endsAt: Timestamp.nullable().optional(),
};

export const CreateCampaignRequest = z
  .object({
    name: z.string().trim().min(2).max(120),
    locationId: Uuid,
    gameType: z.literal('spin-win'),
    spinWin: SpinWinSetup,
    ...Window,
  })
  .meta({ id: 'CreateCampaignRequest' });
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequest>;

/** Drafts only. Sending spinWin replaces the wheel and its prizes. */
export const UpdateCampaignRequest = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    locationId: Uuid.optional(),
    spinWin: SpinWinSetup.optional(),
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
