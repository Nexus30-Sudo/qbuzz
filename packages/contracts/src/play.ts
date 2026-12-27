/**
 * Public play API used by the customer web app after scanning a QR code. No sign-in: the device is
 * identified by an opaque http-only cookie, and every decision is made on the server.
 */
import { z } from 'zod';
import { CampaignAppearance } from './campaigns.js';
import { Timestamp, Uuid } from './common.js';
import { CustomerVoucher } from './vouchers.js';

/** 128-bit codes, base64url without padding (22 characters). */
export const QrCodeValue = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, 'Not a valid QR code');

export const PlayCodeParams = z.object({ code: QrCodeValue });
export const PlaySessionParams = z.object({ code: QrCodeValue, sessionId: Uuid });

export const CampaignAvailability = z.enum(['live', 'not_started', 'paused', 'ended']);
export type CampaignAvailability = z.infer<typeof CampaignAvailability>;

export const PublicSlice = z
  .object({
    id: z.string(),
    label: z.string(),
    accessibleLabel: z.string(),
    color: z.string(),
    /** Disclosed odds, e.g. 12.5 for 12.5%. */
    oddsPercent: z.number(),
    isPrize: z.boolean(),
  })
  .meta({ id: 'PublicSlice' });
export type PublicSlice = z.infer<typeof PublicSlice>;

export const PlayOutcome = z
  .object({
    sliceId: z.string(),
    sliceIndex: z.int(),
    isPrize: z.boolean(),
    prizeName: z.string().nullable(),
    /** Demo outcomes come with demo vouchers: practice only, not real rewards. */
    demo: z.boolean(),
    decidedAt: Timestamp,
    /** The voucher for a win; null when the slice carried no prize. */
    voucher: CustomerVoucher.nullable(),
  })
  .meta({ id: 'PlayOutcome' });
export type PlayOutcome = z.infer<typeof PlayOutcome>;

export const PlaySession = z
  .object({
    sessionId: Uuid,
    status: z.enum(['started', 'completed']),
    /** Local calendar date at the location; one session per device per campaign per day. */
    playDate: z.iso.date(),
    outcome: PlayOutcome.nullable(),
  })
  .meta({ id: 'PlaySession' });
export type PlaySession = z.infer<typeof PlaySession>;

export const PlayView = z
  .object({
    business: z.object({ name: z.string() }),
    /** The branch whose QR code was scanned; dates on vouchers are shown in its time zone. */
    location: z.object({ name: z.string(), timeZone: z.string() }),
    campaign: z.object({
      name: z.string(),
      availability: CampaignAvailability,
      startsAt: Timestamp.nullable(),
      endsAt: Timestamp.nullable(),
      demoMode: z.boolean(),
    }),
    game: z.object({
      type: z.literal('spin-win'),
      spinDurationMs: z.int(),
      /** Empty until the campaign is published. */
      slices: z.array(PublicSlice),
    }),
    /** Wheel style and celebration effects chosen by the business. */
    appearance: CampaignAppearance,
    /** Today's session for this device, if any (lets the page resume after a reload). */
    play: PlaySession.nullable(),
    /** Vouchers this device won in this campaign on any day, newest first (at most 20). */
    vouchers: z.array(CustomerVoucher),
  })
  .meta({ id: 'PlayView' });
export type PlayView = z.infer<typeof PlayView>;
