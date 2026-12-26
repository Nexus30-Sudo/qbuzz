/**
 * Builds an OpenAPI 3.1 document from the route registry. JSON Schemas come from Zod 4's native
 * converter (draft 2020-12, which OpenAPI 3.1 uses). Schemas registered with `.meta({ id })` are
 * hoisted into `components.schemas` and referenced.
 */
import { z } from 'zod';
import { CLIENT_HEADER, CSRF_HEADER } from './auth.js';
import { ProblemDetails } from './common.js';
import { allRoutes, type RouteDefinition } from './routes.js';

type JsonSchema = Record<string, unknown>;

const STATUS_DESCRIPTIONS: Record<number, string> = {
  400: 'Malformed request',
  401: 'Not signed in or session expired',
  403: 'Signed in but not allowed',
  404: 'Not found (also returned for tenants you are not a member of)',
  409: 'Conflict with the current state',
  410: 'No longer available',
  412: 'If-Match did not match the current version',
  422: 'Validation failed',
  428: 'If-Match header required',
  429: 'Rate limit exceeded',
  500: 'Unexpected error',
  503: 'Service unavailable',
};

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

class SchemaCollector {
  readonly components: Record<string, JsonSchema> = {};

  convert(schema: z.ZodType, io: 'input' | 'output'): JsonSchema {
    const json = z.toJSONSchema(schema, {
      target: 'draft-2020-12',
      io,
      unrepresentable: 'any',
      reused: 'inline',
      cycles: 'ref',
    }) as JsonSchema;
    const defs = (json.$defs ?? {}) as Record<string, JsonSchema>;
    delete json.$defs;
    delete json.$schema;
    for (const [name, definition] of Object.entries(defs)) {
      this.register(name, this.rewriteRefs(definition));
    }
    const rootId = typeof json.id === 'string' ? json.id : undefined;
    if (rootId !== undefined) {
      delete json.id;
      this.register(rootId, this.rewriteRefs(json));
      return { $ref: `#/components/schemas/${rootId}` };
    }
    return this.rewriteRefs(json);
  }

  private register(name: string, schema: JsonSchema): void {
    const existing = this.components[name];
    if (existing !== undefined && JSON.stringify(existing) !== JSON.stringify(schema)) {
      throw new Error(
        `OpenAPI component "${name}" has two different shapes (input vs output?). Give one of them a distinct id.`,
      );
    }
    this.components[name] = schema;
  }

  private rewriteRefs(value: JsonSchema): JsonSchema {
    return JSON.parse(
      JSON.stringify(value).replaceAll('"#/$defs/', '"#/components/schemas/'),
    ) as JsonSchema;
  }
}

function toOpenApiPath(path: string): string {
  return path;
}

function parameterList(
  collector: SchemaCollector,
  location: 'path' | 'query',
  schema: z.ZodObject | undefined,
): JsonSchema[] {
  if (schema === undefined) return [];
  return Object.entries(schema.shape).map(([name, field]) => {
    const fieldSchema = field as z.ZodType;
    const required = location === 'path' || !fieldSchema.safeParse(undefined).success;
    return {
      name,
      in: location,
      required,
      schema: collector.convert(fieldSchema, 'input'),
    };
  });
}

function headerParameters(route: RouteDefinition): JsonSchema[] {
  const headers: JsonSchema[] = [];
  if (route.auth !== 'public') {
    headers.push({
      name: CLIENT_HEADER,
      in: 'header',
      required: true,
      description: 'Which web app is calling; selects the matching session cookie.',
      schema: { type: 'string', enum: route.clients ?? [] },
    });
    if (UNSAFE_METHODS.has(route.method)) {
      headers.push({
        name: CSRF_HEADER,
        in: 'header',
        required: true,
        description: 'CSRF token from the session response.',
        schema: { type: 'string' },
      });
    }
  }
  if (route.idempotency === 'required') {
    headers.push({
      name: 'Idempotency-Key',
      in: 'header',
      required: true,
      description:
        'Unique key per logical operation (1–255 chars). Retries with the same key and payload replay the original response.',
      schema: { type: 'string', minLength: 1, maxLength: 255 },
    });
  }
  if (route.ifMatch === true) {
    headers.push({
      name: 'If-Match',
      in: 'header',
      required: true,
      description: 'Current resource version as an ETag, e.g. "3".',
      schema: { type: 'string' },
    });
  }
  return headers;
}

export function buildOpenApiDocument(options: { version: string }): JsonSchema {
  const collector = new SchemaCollector();
  const problemRef = collector.convert(ProblemDetails, 'output');
  const paths: Record<string, Record<string, JsonSchema>> = {};

  for (const route of allRoutes) {
    const hasInput =
      route.params !== undefined || route.query !== undefined || route.body !== undefined;
    const errorStatuses = new Set<number>([...route.errors, 500]);
    if (hasInput) errorStatuses.add(422);
    if (route.body !== undefined) errorStatuses.add(400);
    errorStatuses.add(429);

    const responses: Record<string, JsonSchema> = {};
    responses[String(route.successStatus)] =
      route.response === null
        ? { description: 'No content' }
        : {
            description: 'Success',
            content: {
              'application/json': { schema: collector.convert(route.response, 'output') },
            },
          };
    for (const status of [...errorStatuses].sort((a, b) => a - b)) {
      responses[String(status)] = {
        description: STATUS_DESCRIPTIONS[status] ?? 'Error',
        content: { 'application/problem+json': { schema: problemRef } },
      };
    }

    const operation: JsonSchema = {
      operationId: route.id,
      summary: route.summary,
      ...(route.description === undefined ? {} : { description: route.description }),
      tags: [...route.tags],
      parameters: [
        ...parameterList(collector, 'path', route.params),
        ...parameterList(collector, 'query', route.query),
        ...headerParameters(route),
      ],
      ...(route.body === undefined
        ? {}
        : {
            requestBody: {
              required: true,
              content: { 'application/json': { schema: collector.convert(route.body, 'input') } },
            },
          }),
      responses,
      security: route.auth === 'public' ? [] : [{ sessionCookie: [] }],
      'x-qbuzz-auth': route.auth,
      ...(route.permission === undefined ? {} : { 'x-qbuzz-permission': route.permission }),
      ...(route.clients === undefined ? {} : { 'x-qbuzz-clients': [...route.clients] }),
    };

    const pathKey = toOpenApiPath(route.path);
    paths[pathKey] ??= {};
    paths[pathKey][route.method.toLowerCase()] = operation;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'QBUZZ API',
      version: options.version,
      description:
        'REST API for the QBUZZ customer engagement platform. Generated from packages/contracts — do not edit by hand.',
    },
    servers: [{ url: '/', description: 'Same origin (web apps proxy /api to the API)' }],
    paths,
    components: {
      schemas: Object.fromEntries(
        Object.entries(collector.components).sort(([a], [b]) => a.localeCompare(b)),
      ),
      securitySchemes: {
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'qbz_<client>_session',
          description:
            'HttpOnly session cookie set by POST /v1/auth/login. The name depends on the client app (e.g. qbz_dashboard_session; prefixed with __Host- in production).',
        },
      },
    },
  };
}
