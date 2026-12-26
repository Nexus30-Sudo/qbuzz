import { z } from 'zod';
import {
  CountryCode,
  CurrencyCode,
  Email,
  LocaleTag,
  Slug,
  Timestamp,
  TimeZone,
  Uuid,
} from './common.js';
import { InvitationCreated } from './members.js';

export const TenantStatus = z.enum(['active', 'suspended', 'archived']);
export type TenantStatus = z.infer<typeof TenantStatus>;

export const Tenant = z
  .object({
    id: Uuid,
    slug: Slug,
    name: z.string(),
    status: TenantStatus,
    countryCode: CountryCode,
    defaultLocale: LocaleTag,
    defaultTimezone: z.string(),
    currency: CurrencyCode,
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .meta({ id: 'Tenant' });
export type Tenant = z.infer<typeof Tenant>;

export const CreateTenantRequest = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: Slug,
    countryCode: CountryCode.default('IN'),
    defaultLocale: LocaleTag.default('en-IN'),
    defaultTimezone: TimeZone.default('Asia/Kolkata'),
    currency: CurrencyCode.default('INR'),
    ownerEmail: Email,
  })
  .meta({ id: 'CreateTenantRequest' });
export type CreateTenantRequest = z.infer<typeof CreateTenantRequest>;

export const CreateTenantResponse = z
  .object({
    tenant: Tenant,
    ownerInvitation: InvitationCreated,
  })
  .meta({ id: 'CreateTenantResponse' });
export type CreateTenantResponse = z.infer<typeof CreateTenantResponse>;

export const UpdateTenantStatusRequest = z
  .object({
    status: z.enum(['active', 'suspended']),
    reason: z.string().trim().min(3).max(500),
  })
  .meta({ id: 'UpdateTenantStatusRequest' });
export type UpdateTenantStatusRequest = z.infer<typeof UpdateTenantStatusRequest>;

export const TenantListQuery = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: TenantStatus.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
export type TenantListQuery = z.infer<typeof TenantListQuery>;
