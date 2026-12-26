import { z } from 'zod';
import { CountryCode, Timestamp, TimeZone, Uuid } from './common.js';

export const LocationStatus = z.enum(['active', 'archived']);
export type LocationStatus = z.infer<typeof LocationStatus>;

export const Address = z
  .object({
    line1: z.string().trim().max(200).nullable(),
    line2: z.string().trim().max(200).nullable(),
    city: z.string().trim().max(100).nullable(),
    region: z.string().trim().max(100).nullable(),
    postalCode: z.string().trim().max(20).nullable(),
    countryCode: CountryCode.nullable(),
  })
  .meta({ id: 'Address' });
export type Address = z.infer<typeof Address>;

export const Location = z
  .object({
    id: Uuid,
    tenantId: Uuid,
    code: z.string(),
    name: z.string(),
    timezone: z.string(),
    address: Address,
    status: LocationStatus,
    version: z.int(),
    createdAt: Timestamp,
    updatedAt: Timestamp,
  })
  .meta({ id: 'Location' });
export type Location = z.infer<typeof Location>;

const LocationCode = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Use letters, digits, hyphens and underscores')
  .transform((value) => value.toUpperCase());

/** Every address field is optional; on update only the fields sent are changed (null clears). */
const AddressInput = z.object({
  line1: z.string().trim().max(200).nullable().optional(),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  region: z.string().trim().max(100).nullable().optional(),
  postalCode: z.string().trim().max(20).nullable().optional(),
  countryCode: CountryCode.nullable().optional(),
});

export const CreateLocationRequest = z
  .object({
    code: LocationCode,
    name: z.string().trim().min(2).max(120),
    timezone: TimeZone,
    address: AddressInput.optional(),
  })
  .meta({ id: 'CreateLocationRequest' });
export type CreateLocationRequest = z.infer<typeof CreateLocationRequest>;

export const UpdateLocationRequest = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    timezone: TimeZone.optional(),
    address: AddressInput.optional(),
    status: LocationStatus.optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Provide at least one field to change',
  })
  .meta({ id: 'UpdateLocationRequest' });
export type UpdateLocationRequest = z.infer<typeof UpdateLocationRequest>;

export const LocationParams = z.object({ tenantId: Uuid, locationId: Uuid });
