import {
  Inject,
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RouteDefinition } from '@qbuzz/contracts';
import { withContext, type Database } from '@qbuzz/db';
import type { Response } from 'express';
import { from, lastValueFrom, map, type Observable } from 'rxjs';
import type { z } from 'zod';
import { DB } from '../database/database.module.js';
import { headerValue } from '../common/http.js';
import { ProblemError, problem, type FieldError } from '../common/problem.js';
import { RequestContext } from '../common/request-context.js';
import { ROUTE_CONTRACT, type RequestWithInput } from '../common/route.decorator.js';
import { IdempotencyService } from './idempotency.service.js';

function fieldErrors(prefix: string, error: z.ZodError): FieldError[] {
  return error.issues.map((issue) => ({
    path: [prefix, ...issue.path.map(String)].join('.'),
    message: issue.message,
    code: issue.code,
  }));
}

function parsePart(prefix: string, schema: z.ZodType | undefined, value: unknown): unknown {
  if (schema === undefined) return undefined;
  const result = schema.safeParse(value ?? (prefix === 'body' ? undefined : {}));
  if (!result.success) throw problem.validation(fieldErrors(prefix, result.error));
  return result.data;
}

/**
 * Global unit-of-work interceptor:
 *  1. validates params/query/body against the contract (422 with field errors);
 *  2. opens one transaction per request with the RLS context (read-only for GET);
 *  3. applies Idempotency-Key semantics inside that transaction;
 *  4. serialises the handler result through the response schema (strips unknown fields);
 *  5. stores the idempotent response, then commits.
 */
@Injectable()
export class ApiInterceptor implements NestInterceptor {
  private readonly logger = new Logger('ApiInterceptor');

  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
    private readonly idempotency: IdempotencyService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const route = this.reflector.get<RouteDefinition | undefined>(
      ROUTE_CONTRACT,
      context.getHandler(),
    );
    if (route === undefined) return next.handle();
    const request = context.switchToHttp().getRequest<RequestWithInput>();
    const response = context.switchToHttp().getResponse<Response>();

    request.validated = {
      params: parsePart('params', route.params, request.params),
      query: parsePart('query', route.query, request.query),
      body: parsePart('body', route.body, request.body),
    };

    if (route.id.startsWith('health.')) {
      return next.handle().pipe(map((output: unknown) => this.serialise(route, output)));
    }
    return from(this.runInTransaction(route, request, response, next));
  }

  private async runInTransaction(
    route: RouteDefinition,
    request: RequestWithInput,
    response: Response,
    next: CallHandler,
  ): Promise<unknown> {
    const state = RequestContext.get();
    const readOnly = route.method === 'GET';
    return withContext(
      this.db,
      { tenantId: state.tenant?.tenantId ?? null, userId: state.auth?.userId ?? null },
      async (tx) => {
        state.tx = tx;
        try {
          let claimId: string | undefined;
          if (route.idempotency === 'required') {
            const key = this.idempotency.parseKey(headerValue(request.headers['idempotency-key']));
            const auth = RequestContext.auth();
            const claim = await this.idempotency.claim(tx, {
              scope: `user:${auth.userId}`,
              key,
              requestHash: this.idempotency.requestHash(
                route.id,
                request.validated?.params,
                request.validated?.body,
              ),
              method: route.method,
              path: request.path,
            });
            if (claim.kind === 'replay') {
              response.setHeader('Idempotent-Replayed', 'true');
              return claim.body;
            }
            claimId = claim.id;
          }
          const output: unknown = await lastValueFrom(next.handle() as Observable<unknown>, {
            defaultValue: undefined,
          });
          const body = this.serialise(route, output);
          if (claimId !== undefined)
            await this.idempotency.complete(tx, claimId, route.successStatus, body);
          return body;
        } finally {
          state.tx = undefined;
        }
      },
      { readOnly },
    );
  }

  private serialise(route: RouteDefinition, output: unknown): unknown {
    if (route.response === null) return undefined;
    const result = route.response.safeParse(output);
    if (!result.success) {
      this.logger.error(
        { route: route.id, issues: result.error.issues },
        'Response violates its contract',
      );
      throw new ProblemError(
        500,
        'internal_error',
        'Internal error',
        'The server produced an invalid response.',
      );
    }
    return result.data;
  }
}
