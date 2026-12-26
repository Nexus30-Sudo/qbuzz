import { Injectable } from '@nestjs/common';
import {
  checkPasswordPolicy,
  hashPassword,
  hashToken,
  maskEmail,
  PASSWORD_PROBLEM_MESSAGES,
} from '@qbuzz/auth';
import {
  roleHasPermission,
  type AcceptInvitationRequest,
  type AcceptInvitationResponse,
  type InvitationPreview,
} from '@qbuzz/contracts';
import {
  applyContext,
  invitationLocations,
  invitations,
  membershipLocations,
  memberships,
  newId,
  tenants,
  users,
  type Transaction,
} from '@qbuzz/db';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { Response } from 'express';
import type { z } from 'zod';
import { invitationStatus } from '../../common/mappers.js';
import { isUniqueViolation } from '../../common/pg-errors.js';
import { problem, type FieldError } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { SessionService } from '../../core/session.service.js';

const UNAVAILABLE =
  'This invitation has expired, was revoked or was already used. Ask the business owner for a new one.';

@Injectable()
export class InvitationAcceptanceService {
  constructor(
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
  ) {}

  async preview(token: string): Promise<z.input<typeof InvitationPreview>> {
    const tx = RequestContext.tx();
    const { invitation, tenant } = await this.resolve(tx, token);
    if (invitationStatus(invitation) !== 'pending' || tenant.status !== 'active') {
      throw problem.gone('invitation_unavailable', UNAVAILABLE);
    }
    const account = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, invitation.email))
      .limit(1);
    return {
      tenantName: tenant.name,
      role: invitation.role,
      emailHint: maskEmail(invitation.email),
      expiresAt: invitation.expiresAt.toISOString(),
      accountExists: account.length > 0,
    };
  }

  async accept(
    token: string,
    input: AcceptInvitationRequest,
    response: Response,
  ): Promise<z.input<typeof AcceptInvitationResponse>> {
    const tx = RequestContext.tx();
    const state = RequestContext.get();
    const { invitation, tenant } = await this.resolve(tx, token);
    if (invitationStatus(invitation) !== 'pending' || tenant.status !== 'active') {
      throw problem.gone('invitation_unavailable', UNAVAILABLE);
    }

    const existing = (
      await tx.select().from(users).where(eq(users.email, invitation.email)).limit(1)
    )[0];
    if (existing !== undefined && state.auth?.userId !== existing.id) {
      throw problem.conflict(
        'sign_in_required',
        'An account already exists for this e-mail. Sign in to the dashboard as that account, then open the invitation link again.',
      );
    }
    if (existing === undefined && state.auth !== undefined) {
      throw problem.conflict(
        'wrong_account',
        'You are signed in as a different account. Sign out, then open the link again.',
      );
    }
    if (existing === undefined) this.assertNewAccountInput(input, invitation.email);

    // Claim first: a concurrent acceptance blocks on this row lock and then finds it taken.
    const now = new Date();
    const claimed = await tx
      .update(invitations)
      .set({ acceptedAt: now })
      .where(
        and(
          eq(invitations.id, invitation.id),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, now),
        ),
      )
      .returning({ id: invitations.id });
    if (claimed.length === 0) throw problem.gone('invitation_unavailable', UNAVAILABLE);

    let userId = existing?.id;
    if (userId === undefined) {
      userId = newId();
      try {
        await tx.insert(users).values({
          id: userId,
          email: invitation.email,
          displayName: input.displayName ?? '',
          passwordHash: await hashPassword(input.password ?? ''),
          emailVerifiedAt: null,
        });
      } catch (error) {
        if (isUniqueViolation(error, 'users_email_key')) {
          throw problem.conflict(
            'sign_in_required',
            'An account was just created for this e-mail. Sign in and try again.',
          );
        }
        throw error;
      }
    }
    await tx
      .update(invitations)
      .set({ acceptedByUserId: userId })
      .where(eq(invitations.id, invitation.id));

    const membershipId = newId();
    try {
      await tx.insert(memberships).values({
        id: membershipId,
        tenantId: tenant.id,
        userId,
        role: invitation.role,
        allLocations: invitation.allLocations,
      });
    } catch (error) {
      if (isUniqueViolation(error, 'memberships_tenant_id_user_id_key')) {
        throw problem.conflict('already_member', 'You are already a member of this business.');
      }
      throw error;
    }
    await tx.execute(sql`
      insert into ${membershipLocations} (tenant_id, membership_id, location_id)
      select tenant_id, ${membershipId}, location_id from ${invitationLocations}
      where invitation_id = ${invitation.id}
    `);

    await this.audit.tenantEvent(tenant.id, {
      action: 'invitation.accepted',
      targetType: 'invitation',
      targetId: invitation.id,
      metadata: { membershipId, role: invitation.role, newAccount: existing === undefined },
    });
    await this.audit.publish({
      type: 'member.joined',
      tenantId: tenant.id,
      aggregateType: 'membership',
      aggregateId: membershipId,
      payload: { membershipId, role: invitation.role },
    });

    let signedIn = existing !== undefined;
    if (existing === undefined && roleHasPermission(invitation.role, 'dashboard.access')) {
      const session = await this.sessions.create(tx, {
        userId,
        client: 'dashboard',
        ip: state.ip,
        userAgent: state.userAgent,
      });
      this.sessions.setCookie(response, 'dashboard', session.token, session.expiresAt);
      signedIn = true;
    }
    return { tenantId: tenant.id, membershipId, signedIn };
  }

  /** Resolves the token through the narrow definer function, then reads the rows under RLS. */
  private async resolve(tx: Transaction, token: string) {
    const lookup = await tx.execute<{ invitation_id: string; tenant_id: string }>(
      sql`select invitation_id, tenant_id from app.find_invitation_by_token(${hashToken(token)})`,
    );
    const match = lookup.rows[0];
    if (match === undefined) throw problem.notFound('invitation');
    await applyContext(tx, {
      tenantId: match.tenant_id,
      userId: RequestContext.get().auth?.userId ?? null,
    });
    // No row lock here (preview runs read-only); accept() claims the row with a conditional UPDATE.
    const invitation = (
      await tx.select().from(invitations).where(eq(invitations.id, match.invitation_id)).limit(1)
    )[0];
    const tenant = (
      await tx.select().from(tenants).where(eq(tenants.id, match.tenant_id)).limit(1)
    )[0];
    if (invitation === undefined || tenant === undefined) throw problem.notFound('invitation');
    return { invitation, tenant };
  }

  private assertNewAccountInput(input: AcceptInvitationRequest, email: string): void {
    const errors: FieldError[] = [];
    if (input.displayName === undefined)
      errors.push({ path: 'body.displayName', message: 'Enter your name', code: 'required' });
    if (input.password === undefined) {
      errors.push({ path: 'body.password', message: 'Choose a password', code: 'required' });
    } else {
      for (const issue of checkPasswordPolicy(input.password, email)) {
        errors.push({
          path: 'body.password',
          message: PASSWORD_PROBLEM_MESSAGES[issue],
          code: issue,
        });
      }
    }
    if (errors.length > 0) throw problem.validation(errors);
  }
}
