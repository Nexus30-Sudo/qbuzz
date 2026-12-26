import { describe, expect, it } from 'vitest';
import {
  allRoutes,
  CreateInvitationRequest,
  CreateLocationRequest,
  decodeCursor,
  encodeCursor,
  LoginRequest,
  UpdateMemberRequest,
} from '../src/index.js';
import { buildOpenApiDocument } from '../src/openapi.js';

describe('route registry', () => {
  it('has unique ids and unique method+path pairs', () => {
    const ids = allRoutes.map((route) => route.id);
    expect(new Set(ids).size).toBe(ids.length);
    const keys = allRoutes.map((route) => `${route.method} ${route.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('declares path params for every {placeholder} and nothing else', () => {
    for (const route of allRoutes) {
      const placeholders = [...route.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      const declared = Object.keys(route.params?.shape ?? {}).sort();
      expect(declared, route.id).toEqual(placeholders);
    }
  });

  it('requires a permission and clients for every protected route', () => {
    for (const route of allRoutes) {
      if (route.auth === 'tenant' || route.auth === 'platform') {
        expect(route.permission, route.id).toBeDefined();
      }
      if (route.auth !== 'public') {
        expect(route.clients?.length, route.id).toBeGreaterThan(0);
      }
    }
  });

  it('makes every create idempotent (natural idempotency only on public routes)', () => {
    for (const route of allRoutes) {
      if (route.method === 'POST' && route.successStatus === 201) {
        const allowed = route.auth === 'public' ? ['required', 'natural'] : ['required'];
        expect(allowed, route.id).toContain(route.idempotency);
      }
      if (route.idempotency === 'natural') expect(route.auth, route.id).toBe('public');
    }
  });

  it('keeps tenant routes under /v1/tenants/{tenantId}', () => {
    for (const route of allRoutes.filter((r) => r.auth === 'tenant')) {
      expect(route.path.startsWith('/v1/tenants/{tenantId}'), route.id).toBe(true);
    }
  });
});

describe('request schemas', () => {
  it('normalises e-mail addresses', () => {
    const parsed = LoginRequest.parse({
      email: '  Owner@Example.COM ',
      password: 'x',
      client: 'dashboard',
    });
    expect(parsed.email).toBe('owner@example.com');
  });

  it('upper-cases location codes and rejects unknown time zones', () => {
    expect(
      CreateLocationRequest.parse({ code: 'blr-01', name: 'Bengaluru', timezone: 'Asia/Kolkata' })
        .code,
    ).toBe('BLR-01');
    expect(
      CreateLocationRequest.safeParse({ code: 'X1', name: 'Nowhere', timezone: 'Mars/Olympus' })
        .success,
    ).toBe(false);
  });

  it('requires a location when a member is not allowed all locations', () => {
    expect(
      CreateInvitationRequest.safeParse({ email: 'a@b.co', role: 'cashier', allLocations: false })
        .success,
    ).toBe(false);
    expect(UpdateMemberRequest.safeParse({ allLocations: false, locationIds: [] }).success).toBe(
      false,
    );
    expect(UpdateMemberRequest.safeParse({}).success).toBe(false);
  });
});

describe('cursors', () => {
  it('round-trips and rejects tampering', () => {
    const id = '0192f1a4-7b3c-7d2e-8f00-1234567890ab';
    expect(decodeCursor(encodeCursor(id))).toBe(id);
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(encodeCursor('drop table'))).toBeNull();
  });
});

describe('OpenAPI document', () => {
  const document = buildOpenApiDocument({ version: 'test' }) as {
    openapi: string;
    paths: Record<string, Record<string, { operationId: string; parameters: { name: string }[] }>>;
    components: { schemas: Record<string, unknown> };
  };

  it('covers every route exactly once', () => {
    const operationIds = Object.values(document.paths).flatMap((item) =>
      Object.values(item).map((operation) => operation.operationId),
    );
    expect(operationIds.sort()).toEqual(allRoutes.map((route) => route.id).sort());
  });

  it('hoists shared schemas into components and documents the idempotency header', () => {
    expect(document.openapi).toBe('3.1.0');
    expect(document.components.schemas).toHaveProperty('ProblemDetails');
    expect(document.components.schemas).toHaveProperty('Location');
    const create = document.paths['/v1/tenants/{tenantId}/locations']?.post;
    expect(create?.parameters.map((parameter) => parameter.name)).toContain('Idempotency-Key');
  });
});
