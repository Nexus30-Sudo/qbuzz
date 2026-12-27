/**
 * Vouchers and staff redemption (M07/M08, QB-112/QB-113).
 *
 * A customer who wins gets a voucher: a 12-character code, valid for a fixed number of days. Staff
 * check it at a branch they work at and redeem it exactly once. A mistaken redemption can be voided
 * by someone allowed to approve voids at that branch, which gives the voucher back to the customer.
 * The owner or an admin can cancel an unused voucher (for example one shared online); finance and
 * managers read the rewards report and download it for their accounts.
 */
import { z } from 'zod';
import { Timestamp, Uuid } from './common.js';

/** Crockford base32: no I, L, O or U, so codes survive being read aloud and typed in. */
export const VOUCHER_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 12 characters × 5 bits = 60 bits, drawn from a keyed hash (never sequential). */
export const VOUCHER_CODE_LENGTH = 12;
/**
 * A voucher can be used until the end of the 30th day after the day it was won, in the time zone of
 * the branch where it was won. A per-prize setting comes with the rewards screens.
 */
export const VOUCHER_VALID_DAYS = 30;

/**
 * Why the business cancelled an unused voucher. Kept with the voucher for the records; the customer
 * only sees that it was cancelled.
 */
export const VOUCHER_CANCEL_REASONS = ['misuse', 'mistake', 'customer_request', 'other'] as const;
export const VoucherCancelReason = z.enum(VOUCHER_CANCEL_REASONS);
export type VoucherCancelReason = z.infer<typeof VoucherCancelReason>;

/**
 * Canonical form of a code someone typed or scanned: upper case, spaces and dashes removed, and the
 * letters people mistake for digits read as those digits (I and L as 1, O as 0). Returns null when
 * the result cannot be a voucher code.
 */
export function normaliseVoucherCode(input: string): string | null {
  const compact = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
  if (compact.length !== VOUCHER_CODE_LENGTH) return null;
  for (const character of compact) {
    if (!VOUCHER_CODE_ALPHABET.includes(character)) return null;
  }
  return compact;
}

/** Groups of four for reading aloud: "ABCD-EFGH-JKMN". */
export function formatVoucherCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

/** What staff type or scan; parsed into the canonical 12 characters. */
export const VoucherCodeInput = z
  .string()
  .max(40)
  .transform((value, context) => {
    const code = normaliseVoucherCode(value);
    if (code === null) {
      context.addIssue({
        code: 'custom',
        message: 'A voucher code has 12 letters and digits, like ABCD-EFGH-JKMN',
      });
      return z.NEVER;
    }
    return code;
  });

/**
 * - issued: can be used;
 * - redeemed: used at a counter;
 * - expired: never used, and its last day has passed;
 * - cancelled: the business cancelled it before it was used. Final.
 */
export const VoucherStatus = z.enum(['issued', 'redeemed', 'expired', 'cancelled']);
export type VoucherStatus = z.infer<typeof VoucherStatus>;

/** A voucher as its winner sees it on the phone that won it. */
export const CustomerVoucher = z
  .object({
    /** "ABCD-EFGH-JKMN"; shown only while the voucher can be used. */
    code: z.string().nullable(),
    prizeName: z.string(),
    status: VoucherStatus,
    issuedAt: Timestamp,
    /** The first instant the voucher is no longer valid. */
    expiresAt: Timestamp,
    redeemedAt: Timestamp.nullable(),
    /** When the business cancelled it, if it did. */
    cancelledAt: Timestamp.nullable(),
    /** Won in a demo campaign: practice only, not a real reward. */
    demo: z.boolean(),
  })
  .meta({ id: 'CustomerVoucher' });
export type CustomerVoucher = z.infer<typeof CustomerVoucher>;

// ── Staff: check and redeem ────────────────────────────────────────────────────────────────────

export const VoucherCodeRequest = z.object({ code: VoucherCodeInput }).meta({
  id: 'VoucherCodeRequest',
});
export type VoucherCodeRequest = z.output<typeof VoucherCodeRequest>;

/** The minimum staff need before redeeming. Nothing about the customer. */
export const VoucherPreview = z
  .object({
    /** valid: can be redeemed now. */
    status: z.enum(['valid', 'redeemed', 'expired', 'cancelled']),
    prizeName: z.string(),
    campaignName: z.string(),
    demo: z.boolean(),
    issuedAt: Timestamp,
    expiresAt: Timestamp,
    /** Where and when it was redeemed, if it was. */
    redeemed: z.object({ at: Timestamp, locationName: z.string() }).nullable(),
    /** When the business cancelled it, if it did. Never why: that stays in the dashboard. */
    cancelled: z.object({ at: Timestamp }).nullable(),
  })
  .meta({ id: 'VoucherPreview' });
export type VoucherPreview = z.infer<typeof VoucherPreview>;

export const StaffMember = z.object({ name: z.string() }).meta({ id: 'StaffMember' });

export const VoidRequestStatus = z.enum(['pending', 'approved', 'rejected']);
export type VoidRequestStatus = z.infer<typeof VoidRequestStatus>;

const voidRequestFields = {
  id: Uuid,
  status: VoidRequestStatus,
  reason: z.string(),
  requestedAt: Timestamp,
  requestedBy: StaffMember,
  decidedAt: Timestamp.nullable(),
  decidedBy: StaffMember.nullable(),
  decisionNote: z.string().nullable(),
  /** Send as If-Match when approving or rejecting. */
  version: z.int().min(1),
};

const redemptionFields = {
  id: Uuid,
  /** voided: reversed by an approved void; the voucher went back to the customer. */
  status: z.enum(['completed', 'voided']),
  prizeName: z.string(),
  campaignName: z.string(),
  demo: z.boolean(),
  location: z.object({ id: Uuid, name: z.string() }),
  redeemedAt: Timestamp,
  redeemedBy: StaffMember,
  voidedAt: Timestamp.nullable(),
};

export const RedemptionSummary = z.object(redemptionFields).meta({ id: 'RedemptionSummary' });

export const Redemption = z
  .object({
    ...redemptionFields,
    /** The latest request to void this redemption, if anyone asked. */
    voidRequest: z.object(voidRequestFields).nullable(),
  })
  .meta({ id: 'Redemption' });
export type Redemption = z.infer<typeof Redemption>;

export const VoidRequest = z
  .object({ ...voidRequestFields, redemption: RedemptionSummary })
  .meta({ id: 'VoidRequest' });
export type VoidRequest = z.infer<typeof VoidRequest>;

export const VoidRedemptionRequest = z
  .object({
    /** Why the redemption should be reversed, e.g. "Scanned the wrong phone". */
    reason: z.string().trim().min(3, 'Say why, in a few words').max(300),
  })
  .meta({ id: 'VoidRedemptionRequest' });
export type VoidRedemptionRequest = z.output<typeof VoidRedemptionRequest>;

export const VoidDecisionRequest = z
  .object({ note: z.string().trim().min(1).max(300).optional() })
  .meta({ id: 'VoidDecisionRequest' });
export type VoidDecisionRequest = z.output<typeof VoidDecisionRequest>;

export const VoidRequestListQuery = z.object({
  /** decided: approved or rejected. */
  status: z.enum(['pending', 'approved', 'rejected', 'decided']).default('pending'),
  /** Only this branch (it must be one the caller approves for). */
  locationId: Uuid.optional(),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type VoidRequestListQuery = z.output<typeof VoidRequestListQuery>;

// ── Dashboard: vouchers, cancelling, the rewards report and downloads ──────────────────────────

const BranchRef = z.object({ id: Uuid, name: z.string() });
/** A branch with its time zone: report days and voucher expiry follow the branch's own clock. */
const BranchWithZone = z.object({ id: Uuid, name: z.string(), timeZone: z.string() });

/** A voucher as the business sees it. Never the code: only the winner's phone shows that. */
export const TenantVoucher = z
  .object({
    id: Uuid,
    prizeName: z.string(),
    campaign: z.object({ id: Uuid, name: z.string() }),
    demo: z.boolean(),
    status: VoucherStatus,
    wonAt: Timestamp,
    /** The branch whose QR code was scanned. */
    location: BranchWithZone,
    /** The first instant the voucher is no longer valid. */
    expiresAt: Timestamp,
    redeemed: z.object({ at: Timestamp, location: BranchRef, by: StaffMember }).nullable(),
    cancelled: z
      .object({
        at: Timestamp,
        by: StaffMember,
        reason: VoucherCancelReason,
        note: z.string().nullable(),
      })
      .nullable(),
    /** Send as If-Match when cancelling. */
    version: z.int().min(1),
  })
  .meta({ id: 'TenantVoucher' });
export type TenantVoucher = z.infer<typeof TenantVoucher>;

/** open: can still be used (issued and not past its last day). */
export const VoucherListStatus = z.enum(['all', 'open', 'redeemed', 'expired', 'cancelled']);
export type VoucherListStatus = z.infer<typeof VoucherListStatus>;

export const VoucherListQuery = z.object({
  status: VoucherListStatus.default('all'),
  campaignId: Uuid.optional(),
  /** Only vouchers won at this branch (one the caller can see). */
  locationId: Uuid.optional(),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type VoucherListQuery = z.output<typeof VoucherListQuery>;

export const CancelVoucherRequest = z
  .object({
    reason: VoucherCancelReason,
    /** More detail for the records, e.g. "Posted on a coupon group". Needed when the reason is other. */
    note: z.string().trim().min(1).max(300).optional(),
  })
  .refine((value) => value.reason !== 'other' || value.note !== undefined, {
    message: 'Say why, in a few words',
    path: ['note'],
  })
  .meta({ id: 'CancelVoucherRequest' });
export type CancelVoucherRequest = z.output<typeof CancelVoucherRequest>;

/** The longest period one report or download may cover. */
export const REWARDS_REPORT_MAX_DAYS = 366;

/** A calendar day, YYYY-MM-DD. Each branch counts its own days in its own time zone. */
export const ReportDate = z.iso.date();

function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / 86_400_000;
}

const reportRange = {
  /** First day, inclusive. */
  from: ReportDate,
  /** Last day, inclusive. */
  to: ReportDate,
  campaignId: Uuid.optional(),
};

function checkReportRange(
  value: { from: string; to: string },
  context: { addIssue: (issue: { code: 'custom'; message: string; path: string[] }) => void },
): void {
  const days = dayNumber(value.to) - dayNumber(value.from) + 1;
  if (days < 1) {
    context.addIssue({ code: 'custom', message: 'The last day is before the first', path: ['to'] });
  } else if (days > REWARDS_REPORT_MAX_DAYS) {
    context.addIssue({
      code: 'custom',
      message: `Choose at most ${REWARDS_REPORT_MAX_DAYS} days`,
      path: ['to'],
    });
  }
}

export const RewardsReportQuery = z.object(reportRange).superRefine(checkReportRange);
export type RewardsReportQuery = z.output<typeof RewardsReportQuery>;

const rewardCounts = {
  /** Vouchers won in the period. won = redeemed + open + expired + cancelled. */
  won: z.int().min(0),
  redeemed: z.int().min(0),
  /** Can still be used. */
  open: z.int().min(0),
  /** Never used before their last day passed. */
  expired: z.int().min(0),
  cancelled: z.int().min(0),
  /** Redemptions of these vouchers that were undone (the voucher went back to the customer). */
  undone: z.int().min(0),
};
export const RewardCounts = z.object(rewardCounts).meta({ id: 'RewardCounts' });

export const RewardsReport = z
  .object({
    from: ReportDate,
    to: ReportDate,
    /** The vouchers won in the period, as they stand now. */
    totals: RewardCounts,
    /** By the branch where each voucher was won; branches with no vouchers are left out. */
    byBranch: z.array(z.object({ location: BranchRef, ...rewardCounts })),
    /** How many of the vouchers won came from demo campaigns: practice, not real rewards. */
    demoVouchers: z.int().min(0),
    /**
     * Campaigns with vouchers won in the period, whatever campaign was asked for: the choices for
     * the campaign filter, for people who cannot read the campaigns themselves (finance).
     */
    campaigns: z.array(z.object({ id: Uuid, name: z.string() })),
  })
  .meta({ id: 'RewardsReport' });
export type RewardsReport = z.infer<typeof RewardsReport>;

/**
 * A page of a download. Downloads are POSTs because each one is recorded in the audit log, and GET
 * requests never write.
 */
export const RewardsExportRequest = z
  .object({
    ...reportRange,
    cursor: z.string().min(1).max(200).optional(),
    limit: z.int().min(1).max(500).default(500),
  })
  .superRefine(checkReportRange)
  .meta({ id: 'RewardsExportRequest' });
export type RewardsExportRequest = z.output<typeof RewardsExportRequest>;

/** One redemption for the accounts. Undone redemptions are included and marked. */
export const RedemptionExportRow = z
  .object({
    id: Uuid,
    redeemedAt: Timestamp,
    /** Where it was redeemed. */
    location: BranchWithZone,
    prizeName: z.string(),
    campaignName: z.string(),
    demo: z.boolean(),
    redeemedBy: StaffMember,
    /** voided: undone by an approved request; the voucher went back to the customer. */
    status: z.enum(['completed', 'voided']),
    undo: z
      .object({
        at: Timestamp,
        reason: z.string(),
        requestedBy: StaffMember,
        approvedBy: StaffMember,
      })
      .nullable(),
    voucher: z.object({ id: Uuid, wonAt: Timestamp, location: BranchWithZone }),
  })
  .meta({ id: 'RedemptionExportRow' });
export type RedemptionExportRow = z.infer<typeof RedemptionExportRow>;
