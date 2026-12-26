import { Inject, Injectable } from '@nestjs/common';
import { generateToken, hashToken } from '@qbuzz/auth';
import type { CreateInvitationRequest, InvitationCreated } from '@qbuzz/contracts';
import {
  invitationLocations,
  invitations,
  memberships,
  newId,
  users,
  type Transaction,
} from '@qbuzz/db';
import { and, eq, isNull, lte } from 'drizzle-orm';
import type { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { toInvitation } from '../../common/mappers.js';
import { isUniqueViolation } from '../../common/pg-errors.js';
import { problem } from '../../common/problem.js';
import { AuditService } from '../../core/audit.service.js';
import { assertActiveLocations } from './location-scope.js';

/**
 * Creates invitations for a tenant. Used by owners (team page) and by platform admins when they
 * create a tenant with its first owner. The transaction must already carry the tenant context.
 */
@Injectable()
export class InvitationsService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly audit: AuditService,
  ) {}

  async create(
    tx: Transaction,
    tenantId: string,
    input: CreateInvitationRequest,
    invitedByUserId: string,
  ): Promise<z.input<typeof InvitationCreated>> {
    const member = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.tenantId, tenantId), eq(users.email, input.email)))
      .limit(1);
    if (member.length > 0)
      throw problem.conflict('already_member', 'This person is already a member of the team.');

    const locationIds = input.allLocations
      ? []
      : await assertActiveLocations(tx, tenantId, input.locationIds);
    const now = new Date();

    // Expired pending invitations would block the unique "one pending invite per e-mail" index.
    await tx
      .update(invitations)
      .set({ revokedAt: now })
      .where(
        and(
          eq(invitations.tenantId, tenantId),
          eq(invitations.email, input.email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
          lte(invitations.expiresAt, now),
        ),
      );

    const pending = await tx
      .select({ id: invitations.id })
      .from(invitations)
      .where(
        and(
          eq(invitations.tenantId, tenantId),
          eq(invitations.email, input.email),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      )
      .limit(1);
    if (pending.length > 0) {
      throw problem.conflict(
        'invitation_pending',
        'An invitation for this e-mail is already pending. Revoke it to send a new one.',
      );
    }

    const token = generateToken();
    const id = newId();
    let row: typeof invitations.$inferSelect | undefined;
    try {
      [row] = await tx
        .insert(invitations)
        .values({
          id,
          tenantId,
          email: input.email,
          role: input.role,
          allLocations: input.allLocations,
          tokenHash: hashToken(token),
          invitedByUserId,
          expiresAt: new Date(now.getTime() + this.config.invitationTtlMs),
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error, 'invitations_pending_email_key')) {
        throw problem.conflict(
          'invitation_pending',
          'An invitation for this e-mail is already pending.',
        );
      }
      throw error;
    }
    if (row === undefined) throw new Error('Invitation insert returned no row');
    if (locationIds.length > 0) {
      await tx
        .insert(invitationLocations)
        .values(locationIds.map((locationId) => ({ tenantId, invitationId: id, locationId })));
    }

    await this.audit.tenantEvent(tenantId, {
      action: 'invitation.created',
      targetType: 'invitation',
      targetId: id,
      metadata: {
        role: input.role,
        allLocations: input.allLocations,
        locationCount: locationIds.length,
      },
    });
    await this.audit.publish({
      type: 'invitation.created',
      tenantId,
      aggregateType: 'invitation',
      aggregateId: id,
      payload: { invitationId: id, role: input.role },
    });

    return { invitation: toInvitation(row, locationIds), acceptToken: token };
  }
}
