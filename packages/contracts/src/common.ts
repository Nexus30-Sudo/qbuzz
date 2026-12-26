import { z } from 'zod';

/** RFC 9562 UUID (the platform generates UUIDv7). */
export const Uuid = z.uuid();

/** ISO-8601 UTC timestamp as serialised by the API. */
export const Timestamp = z.iso.datetime({ offset: true });

/** Lower-cased, trimmed e-mail address. */
export const Email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

/** IANA time zone name, e.g. "Asia/Kolkata". Validated against the runtime's Intl database. */
export const TimeZone = z
  .string()
  .min(1)
  .max(64)
  .refine(
    (value) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid IANA time zone' },
  );

export const CountryCode = z.string().regex(/^[A-Z]{2}$/, 'Must be an ISO 3166-1 alpha-2 code');
export const CurrencyCode = z.string().regex(/^[A-Z]{3}$/, 'Must be an ISO 4217 code');
export const LocaleTag = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'Must be a BCP 47 tag such as en-IN or ta-IN');

/** URL-safe slug: lower-case letters, digits and single hyphens. */
export const Slug = z
  .string()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lower-case letters, digits and single hyphens');

/**
 * RFC 9457 problem details. Every non-2xx API response uses this shape
 * (content type application/problem+json).
 */
export const ProblemDetails = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    detail: z.string().optional(),
    instance: z.string().optional(),
    code: z.string(),
    traceId: z.string().optional(),
    errors: z
      .array(
        z.object({
          path: z.string(),
          message: z.string(),
          code: z.string().optional(),
        }),
      )
      .optional(),
  })
  .meta({ id: 'ProblemDetails' });
export type ProblemDetails = z.infer<typeof ProblemDetails>;

/** Cursor pagination query. Cursors are opaque to clients. */
export const PageQuery = z.object({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type PageQuery = z.infer<typeof PageQuery>;

export function pageOf<T extends z.ZodType>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });
}

export const TenantParams = z.object({ tenantId: Uuid });
