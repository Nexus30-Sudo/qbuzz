import {
  applyDecorators,
  createParamDecorator,
  HttpCode,
  RequestMapping,
  RequestMethod,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { RouteDefinition } from '@qbuzz/contracts';
import type { Request } from 'express';

export const ROUTE_CONTRACT = Symbol('qbuzz:route-contract');
export const NO_CONTRACT_ALLOWED = Symbol('qbuzz:no-contract-allowed');

/**
 * Binds a handler to its contract: method and path come from the registry (so they cannot drift
 * from the OpenAPI document), and the guard/interceptor read auth, permission, validation and
 * idempotency rules from it.
 */
export function Route(contract: RouteDefinition): MethodDecorator {
  const path = contract.path.replace(/\{(\w+)\}/g, ':$1');
  const decorators: (MethodDecorator | ClassDecorator)[] = [
    SetMetadata(ROUTE_CONTRACT, contract),
    RequestMapping({ path, method: RequestMethod[contract.method] }),
    HttpCode(contract.successStatus),
  ];
  if (contract.rateLimit !== undefined) {
    decorators.push(
      Throttle({
        default: { limit: contract.rateLimit.limit, ttl: contract.rateLimit.ttlSeconds * 1000 },
      }),
    );
  }
  return applyDecorators(...decorators);
}

/** Marks an internal endpoint (e.g. the OpenAPI document) that intentionally has no contract. */
export const AllowWithoutContract = () => SetMetadata(NO_CONTRACT_ALLOWED, true);

export interface ValidatedInput {
  params: unknown;
  query: unknown;
  body: unknown;
}

export type RequestWithInput = Request & { validated?: ValidatedInput };

/** Injects the contract-validated (parsed, normalised) params/query/body. */
export const Input = createParamDecorator(
  (part: keyof ValidatedInput, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest<RequestWithInput>();
    if (request.validated === undefined)
      throw new Error('Input requested before contract validation ran');
    return request.validated[part];
  },
);
