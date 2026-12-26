import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { verifyCsrfToken } from '@qbuzz/auth';
import {
  can,
  CLIENT_HEADER,
  CSRF_HEADER,
  LOCATION_SCOPED_PERMISSIONS,
  platformRoleHasPermission,
  roleHasPermission,
  routes,
  type ClientApp,
  type PlatformPermission,
  type RouteDefinition,
  type TenantPermission,
} from '@qbuzz/contracts';
import {
  membershipLocations,
  memberships,
  platformStaff,
  tenants,
  withContext,
  type Database,
} from '@qbuzz/db';
import { and, eq } from 'drizzle-orm';
import type { Request } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { DB } from '../database/database.module.js';
import { headerValue, parseClient, UNSAFE_METHODS } from '../common/http.js';
import { problem } from '../common/problem.js';
import { RequestContext, type AuthState } from '../common/request-context.js';
import { NO_CONTRACT_ALLOWED, ROUTE_CONTRACT } from '../common/route.decorator.js';
import { SessionService } from './session.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Which tenant permission a client app itself requires (cashiers cannot use the dashboard). */
const CLIENT_ACCESS: Partial<Record<ClientApp, TenantPermission>> = {
  dashboard: 'dashboard.access',
  staff: 'staff_portal.access',
};

/**
 * Global guard. Deny by default: every handler must declare a contract, and the contract decides
 * the authentication mode, allowed client apps and required permission. Order of checks:
 * client header → session → Origin/CSRF (unsafe methods) → platform or tenant authorisation →
 * branch scope.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const route = this.reflector.get<RouteDefinition | undefined>(ROUTE_CONTRACT, handler);
    const request = context.switchToHttp().getRequest<Request>();
    if (route === undefined) {
      if (this.reflector.get<boolean | undefined>(NO_CONTRACT_ALLOWED, handler) === true)
        return true;
      throw problem.forbidden('missing_contract', 'This endpoint is not available.');
    }

    if (UNSAFE_METHODS.has(request.method)) this.verifyOrigin(request);
    const state = RequestContext.get();

    if (route.auth === 'public') {
      if (route.id === routes.invitationAccept.id)
        await this.attachOptionalSession(request, 'dashboard');
      return true;
    }

    const client = parseClient(request.headers[CLIENT_HEADER]);
    if (client === undefined) throw problem.unauthenticated();
    if (route.clients?.includes(client) !== true) {
      throw problem.forbidden('client_not_allowed', 'This action is not available in this app.');
    }

    const auth = await this.sessions.authenticate(request, client);
    state.auth = auth;
    if (UNSAFE_METHODS.has(request.method)) this.verifyCsrf(request, auth);

    if (route.auth === 'session') return true;
    if (route.auth === 'platform') return this.authorisePlatform(route, auth);
    return this.authoriseTenant(route, request, auth);
  }

  private verifyOrigin(request: Request): void {
    const origin = headerValue(request.headers.origin);
    if (origin === undefined || this.config.appOrigins.length === 0) return;
    if (!this.config.appOrigins.includes(origin)) {
      throw problem.forbidden('origin_not_allowed', 'Requests from this origin are not accepted.');
    }
  }

  private verifyCsrf(request: Request, auth: AuthState): void {
    const token = headerValue(request.headers[CSRF_HEADER]);
    if (!verifyCsrfToken(auth.sessionId, this.config.csrfSecret, token)) {
      throw problem.forbidden(
        'csrf_failed',
        'Security check failed. Reload the page and try again.',
      );
    }
  }

  /** Invitation acceptance by an existing user uses their dashboard session when present. */
  private async attachOptionalSession(request: Request, client: ClientApp): Promise<void> {
    if (parseClient(request.headers[CLIENT_HEADER]) !== client) return;
    try {
      const auth = await this.sessions.authenticate(request, client);
      this.verifyCsrf(request, auth);
      RequestContext.get().auth = auth;
    } catch {
      // No usable session: the request continues as anonymous.
    }
  }

  private async authorisePlatform(route: RouteDefinition, auth: AuthState): Promise<boolean> {
    const rows = await this.db
      .select({ role: platformStaff.role })
      .from(platformStaff)
      .where(eq(platformStaff.userId, auth.userId))
      .limit(1);
    const role = rows[0]?.role;
    if (
      role === undefined ||
      !platformRoleHasPermission(role, route.permission as PlatformPermission)
    ) {
      throw problem.forbidden();
    }
    RequestContext.get().platformRole = role;
    return true;
  }

  private async authoriseTenant(
    route: RouteDefinition,
    request: Request,
    auth: AuthState,
  ): Promise<boolean> {
    const tenantId = request.params.tenantId;
    if (typeof tenantId !== 'string' || !UUID_PATTERN.test(tenantId))
      throw problem.notFound('tenant');

    const found = await withContext(
      this.db,
      { userId: auth.userId },
      async (tx) => {
        const rows = await tx
          .select({
            membershipId: memberships.id,
            role: memberships.role,
            status: memberships.status,
            allLocations: memberships.allLocations,
            tenantStatus: tenants.status,
          })
          .from(memberships)
          .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
          .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, auth.userId)))
          .limit(1);
        const membership = rows[0];
        if (membership === undefined || membership.allLocations)
          return { membership, locationIds: [] as string[] };
        const scope = await tx
          .select({ locationId: membershipLocations.locationId })
          .from(membershipLocations)
          .where(eq(membershipLocations.membershipId, membership.membershipId));
        return { membership, locationIds: scope.map((row) => row.locationId) };
      },
      { readOnly: true },
    );

    const membership = found.membership;
    if (membership === undefined || membership.status !== 'active')
      throw problem.notFound('tenant');
    if (membership.tenantStatus !== 'active') {
      throw problem.forbidden(
        'tenant_suspended',
        'This business account is suspended. Contact support.',
      );
    }

    const clientPermission = CLIENT_ACCESS[auth.client];
    if (clientPermission !== undefined && !roleHasPermission(membership.role, clientPermission)) {
      throw problem.forbidden('client_not_allowed', 'Your role cannot use this app.');
    }
    const permission = route.permission as TenantPermission;
    if (!roleHasPermission(membership.role, permission)) throw problem.forbidden();

    const principal = {
      role: membership.role,
      allLocations: membership.allLocations,
      locationIds: found.locationIds,
    };
    const locationId = request.params.locationId;
    if (
      typeof locationId === 'string' &&
      LOCATION_SCOPED_PERMISSIONS.has(permission) &&
      !can(principal, permission, { locationId })
    ) {
      throw problem.notFound('location');
    }

    RequestContext.get().tenant = {
      tenantId,
      membershipId: membership.membershipId,
      ...principal,
    };
    return true;
  }
}
