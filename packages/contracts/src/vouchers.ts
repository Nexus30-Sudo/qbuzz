/**
 * Vouchers and staff redemption (M07/M08, QB-112/QB-113).
 *
 * A customer who wins gets a voucher: a 12-character code, valid for a fixed number of days. Staff
 * check it at a branch they work at and redeem it exactly once. A mistaken redemption can be voided
 * by someone allowed to approve voids at that branch, which gives the voucher back to the customer.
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
 * - expired: never used, and its last day has passed.
 */
export const VoucherStatus = z.enum(['issued', 'redeemed', 'expired']);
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
    status: z.enum(['valid', 'redeemed', 'expired']),
    prizeName: z.string(),
    campaignName: z.string(),
    demo: z.boolean(),
    issuedAt: Timestamp,
    expiresAt: Timestamp,
    /** Where and when it was redeemed, if it was. */
    redeemed: z.object({ at: Timestamp, locationName: z.string() }).nullable(),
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
  status: VoidRequestStatus.default('pending'),
  /** Only this branch (it must be one the caller approves for). */
  locationId: Uuid.optional(),
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type VoidRequestListQuery = z.output<typeof VoidRequestListQuery>;
