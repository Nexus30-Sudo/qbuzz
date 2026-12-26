import { Inject, Injectable } from '@nestjs/common';
import { burnPasswordCheck, csrfTokenFor, verifyPassword } from '@qbuzz/auth';
import {
  roleHasPermission,
  type ClientApp,
  type LoginRequest,
  type PlatformRole,
  type SessionResponse,
  type TenantPermission,
} from '@qbuzz/contracts';
import {
  applyContext,
  membershipLocations,
  memberships,
  platformStaff,
  tenants,
  users,
  type Database,
  type Transaction,
} from '@qbuzz/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Response } from 'express';
import type { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { DB } from '../../database/database.module.js';
import { AuditService } from '../../core/audit.service.js';
import { SessionService } from '../../core/session.service.js';

type SessionBody = z.input<typeof SessionResponse>;
type MembershipRow = SessionBody['memberships'][number];

const CLIENT_PERMISSION: Partial<Record<ClientApp, TenantPermission>> = {
  dashboard: 'dashboard.access',
  staff: 'staff_portal.access',
};

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginRequest, response: Response): Promise<SessionBody> {
    const tx = RequestContext.tx();
    const state = RequestContext.get();
    const user = (await tx.select().from(users).where(eq(users.email, input.email)).limit(1))[0];
    const now = new Date();

    if (user === undefined || user.passwordHash === null || user.status !== 'active') {
      await burnPasswordCheck(input.password);
      throw problem.invalidCredentials();
    }
    if (user.lockedUntil !== null && user.lockedUntil > now) {
      await burnPasswordCheck(input.password);
      throw problem.invalidCredentials();
    }
    if (!(await verifyPassword(user.passwordHash, input.password))) {
      await this.recordFailedLogin(user.id);
      throw problem.invalidCredentials();
    }

    await applyContext(tx, { userId: user.id });
    const platformRole = await this.platformRole(tx, user.id);
    const allMemberships = await this.memberships(tx, user.id);
    this.assertClientAccess(input.client, platformRole, allMemberships);

    await tx
      .update(users)
      .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, user.id));
    const session = await this.sessions.create(tx, {
      userId: user.id,
      client: input.client,
      ip: state.ip,
      userAgent: state.userAgent,
    });
    this.sessions.setCookie(response, input.client, session.token, session.expiresAt);

    if (input.client === 'admin') {
      state.auth = {
        userId: user.id,
        sessionId: session.id,
        client: input.client,
        email: user.email,
        displayName: user.displayName,
        sessionExpiresAt: session.expiresAt,
      };
      await this.audit.platformEvent({
        action: 'auth.admin_login',
        targetType: 'user',
        targetId: user.id,
      });
    }

    return {
      user: { id: user.id, email: user.email, displayName: user.displayName },
      client: input.client,
      platformRole: input.client === 'admin' ? platformRole : null,
      memberships: this.visibleMemberships(input.client, allMemberships),
      csrfToken: csrfTokenFor(session.id, this.config.csrfSecret),
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  async currentSession(): Promise<SessionBody> {
    const auth = RequestContext.auth();
    const tx = RequestContext.tx();
    const platformRole = auth.client === 'admin' ? await this.platformRole(tx, auth.userId) : null;
    const allMemberships = await this.memberships(tx, auth.userId);
    return {
      user: { id: auth.userId, email: auth.email, displayName: auth.displayName },
      client: auth.client,
      platformRole,
      memberships: this.visibleMemberships(auth.client, allMemberships),
      csrfToken: csrfTokenFor(auth.sessionId, this.config.csrfSecret),
      expiresAt: auth.sessionExpiresAt.toISOString(),
    };
  }

  async logout(response: Response): Promise<void> {
    const auth = RequestContext.auth();
    await this.sessions.revoke(RequestContext.tx(), auth.sessionId, 'logout');
    this.sessions.clearCookie(response, auth.client);
  }

  /**
   * Counts the failure outside the request transaction so it persists although the request
   * fails. After LOGIN_MAX_FAILURES consecutive failures the account locks with exponential
   * back-off (1, 2, 4 … minutes, capped at 60).
   */
  private async recordFailedLogin(userId: string): Promise<void> {
    const max = this.config.loginMaxFailures;
    await this.db
      .update(users)
      .set({
        failedLoginCount: sql`${users.failedLoginCount} + 1`,
        lockedUntil: sql`case when ${users.failedLoginCount} + 1 >= ${max}
          then now() + make_interval(mins => least(power(2, ${users.failedLoginCount} + 1 - ${max})::int, 60))
          else ${users.lockedUntil} end`,
      })
      .where(eq(users.id, userId));
  }

  private async platformRole(tx: Transaction, userId: string): Promise<PlatformRole | null> {
    const rows = await tx
      .select({ role: platformStaff.role })
      .from(platformStaff)
      .where(eq(platformStaff.userId, userId))
      .limit(1);
    return rows[0]?.role ?? null;
  }

  /** Active memberships across tenants (allowed by the member_self_read policy). */
  private async memberships(tx: Transaction, userId: string): Promise<MembershipRow[]> {
    const rows = await tx
      .select({
        membershipId: memberships.id,
        tenantId: memberships.tenantId,
        role: memberships.role,
        allLocations: memberships.allLocations,
        tenantName: tenants.name,
        tenantSlug: tenants.slug,
        tenantStatus: tenants.status,
      })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(and(eq(memberships.userId, userId), eq(memberships.status, 'active')))
      .orderBy(tenants.name);
    const scoped = rows.filter((row) => !row.allLocations).map((row) => row.membershipId);
    const scopes =
      scoped.length === 0
        ? []
        : await tx
            .select({
              membershipId: membershipLocations.membershipId,
              locationId: membershipLocations.locationId,
            })
            .from(membershipLocations)
            .where(inArray(membershipLocations.membershipId, scoped));
    return rows.map((row) => ({
      ...row,
      locationIds: scopes
        .filter((scope) => scope.membershipId === row.membershipId)
        .map((scope) => scope.locationId),
    }));
  }

  private visibleMemberships(client: ClientApp, rows: MembershipRow[]): MembershipRow[] {
    const permission = CLIENT_PERMISSION[client];
    if (permission === undefined) return [];
    return rows.filter((row) => roleHasPermission(row.role, permission));
  }

  private assertClientAccess(
    client: ClientApp,
    platformRole: PlatformRole | null,
    rows: MembershipRow[],
  ): void {
    if (client === 'agency') {
      throw problem.forbidden('client_unavailable', 'The agency portal is planned for Phase 4.');
    }
    if (client === 'admin') {
      if (platformRole === null)
        throw problem.forbidden('no_access', 'This account cannot use the platform console.');
      return;
    }
    if (this.visibleMemberships(client, rows).length === 0) {
      throw problem.forbidden('no_access', 'This account has no access to this app.');
    }
  }
}
