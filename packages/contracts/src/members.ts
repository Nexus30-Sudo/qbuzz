import { z } from 'zod';
import { TenantRole } from './authz.js';
import { Email, Timestamp, Uuid } from './common.js';
import { PASSWORD_MAX_LENGTH } from './auth.js';

export const MembershipStatus = z.enum(['active', 'suspended']);
export type MembershipStatus = z.infer<typeof MembershipStatus>;

export const Member = z
  .object({
    membershipId: Uuid,
    userId: Uuid,
    email: z.string(),
    displayName: z.string(),
    role: TenantRole,
    status: MembershipStatus,
    allLocations: z.boolean(),
    locationIds: z.array(Uuid),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .meta({ id: 'Member' });
export type Member = z.infer<typeof Member>;

/** Shared rule: a member either covers all locations or at least one named location. */
const locationScope = <
  T extends { allLocations?: boolean | undefined; locationIds?: string[] | undefined },
>(
  value: T,
  ctx: z.RefinementCtx,
) => {
  if (value.allLocations === false && (value.locationIds?.length ?? 0) === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['locationIds'],
      message: 'Choose at least one location or allow all locations',
    });
  }
};

export const UpdateMemberRequest = z
  .object({
    role: TenantRole.optional(),
    status: MembershipStatus.optional(),
    allLocations: z.boolean().optional(),
    locationIds: z.array(Uuid).max(500).optional(),
  })
  .superRefine(locationScope)
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to change',
  })
  .meta({ id: 'UpdateMemberRequest' });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

export const InvitationStatus = z.enum(['pending', 'accepted', 'revoked', 'expired']);
export type InvitationStatus = z.infer<typeof InvitationStatus>;

export const Invitation = z
  .object({
    id: Uuid,
    email: z.string(),
    role: TenantRole,
    allLocations: z.boolean(),
    locationIds: z.array(Uuid),
    status: InvitationStatus,
    expiresAt: Timestamp,
    createdAt: Timestamp,
    invitedByUserId: Uuid.nullable(),
  })
  .meta({ id: 'Invitation' });
export type Invitation = z.infer<typeof Invitation>;

export const CreateInvitationRequest = z
  .object({
    email: Email,
    role: TenantRole,
    allLocations: z.boolean(),
    locationIds: z.array(Uuid).max(500).default([]),
  })
  .superRefine(locationScope)
  .meta({ id: 'CreateInvitationRequest' });
export type CreateInvitationRequest = z.infer<typeof CreateInvitationRequest>;

/**
 * Returned once when an invitation is created. The token is shown to the inviter a single time
 * (until an e-mail provider is chosen) and is stored only as a hash.
 */
export const InvitationCreated = z
  .object({
    invitation: Invitation,
    acceptToken: z.string(),
  })
  .meta({ id: 'InvitationCreated' });
export type InvitationCreated = z.infer<typeof InvitationCreated>;

export const InvitationTokenParams = z.object({
  token: z.string().min(20).max(200),
});

export const InvitationPreview = z
  .object({
    tenantName: z.string(),
    role: TenantRole,
    emailHint: z.string(),
    expiresAt: Timestamp,
    accountExists: z.boolean(),
  })
  .meta({ id: 'InvitationPreview' });
export type InvitationPreview = z.infer<typeof InvitationPreview>;

export const AcceptInvitationRequest = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    password: z.string().min(1).max(PASSWORD_MAX_LENGTH).optional(),
  })
  .meta({ id: 'AcceptInvitationRequest' });
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequest>;

export const AcceptInvitationResponse = z
  .object({
    tenantId: Uuid,
    membershipId: Uuid,
    signedIn: z.boolean(),
  })
  .meta({ id: 'AcceptInvitationResponse' });
export type AcceptInvitationResponse = z.infer<typeof AcceptInvitationResponse>;
