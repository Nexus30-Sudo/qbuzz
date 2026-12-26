import { Injectable } from '@nestjs/common';
import {
  decodeCursor,
  encodeCursor,
  type Invitation,
  type InvitationStatus,
  type Member,
  type PageQuery,
  type UpdateMemberRequest,
} from '@qbuzz/contracts';
import {
  invitationLocations,
  invitations,
  membershipLocations,
  memberships,
  users,
} from '@qbuzz/db';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { z } from 'zod';
import { toInvitation, toPage } from '../../common/mappers.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { assertActiveLocations } from './location-scope.js';

type MemberBody = z.input<typeof Member>;
type InvitationBody = z.input<typeof Invitation>;

@Injectable()
export class TeamService {
  constructor(private readonly audit: AuditService) {}

  async listMembers(query: PageQuery): Promise<{ items: MemberBody[]; nextCursor: string | null }> {
    const tx = RequestContext.tx();
    const conditions: SQL[] = [eq(memberships.tenantId, RequestContext.tenant().tenantId)];
    if (query.cursor !== undefined) {
      const after = decodeCursor(query.cursor);
      if (after === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(gt(memberships.id, after));
    }
    const rows = await tx
      .select({
        id: memberships.id,
        userId: memberships.userId,
        role: memberships.role,
        status: memberships.status,
        allLocations: memberships.allLocations,
        createdAt: memberships.createdAt,
        updatedAt: memberships.updatedAt,
        email: users.email,
        displayName: users.displayName,
      })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(...conditions))
      .orderBy(asc(memberships.id))
      .limit(query.limit + 1);
    const scopes = await this.scopesFor(
      rows.filter((row) => !row.allLocations).map((row) => row.id),
    );
    return toPage(
      rows,
      query.limit,
      (row) => this.toMember(row, scopes.get(row.id) ?? []),
      encodeCursor,
    );
  }

  async updateMember(membershipId: string, input: UpdateMemberRequest): Promise<MemberBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const current = (
      await tx
        .select({
          id: memberships.id,
          userId: memberships.userId,
          role: memberships.role,
          status: memberships.status,
          allLocations: memberships.allLocations,
          createdAt: memberships.createdAt,
          updatedAt: memberships.updatedAt,
          email: users.email,
          displayName: users.displayName,
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(and(eq(memberships.tenantId, tenantId), eq(memberships.id, membershipId)))
        .for('update', { of: memberships })
    )[0];
    if (current === undefined) throw problem.notFound('member');

    const nextRole = input.role ?? current.role;
    const nextStatus = input.status ?? current.status;
    const losesOwnership =
      current.role === 'owner' &&
      current.status === 'active' &&
      (nextRole !== 'owner' || nextStatus !== 'active');
    if (losesOwnership) {
      // Lock all active owners so two concurrent demotions cannot both succeed.
      const otherOwners = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.tenantId, tenantId),
            eq(memberships.role, 'owner'),
            eq(memberships.status, 'active'),
            ne(memberships.id, membershipId),
          ),
        )
        .for('update');
      if (otherOwners.length === 0) {
        throw problem.conflict('last_owner', 'A business must keep at least one active owner.');
      }
    }

    const previousScope = (await this.scopesFor([membershipId])).get(membershipId) ?? [];
    const nextAllLocations = input.allLocations ?? current.allLocations;
    let nextScope = nextAllLocations ? [] : (input.locationIds ?? previousScope);
    if (!nextAllLocations) {
      if (nextScope.length === 0) {
        throw problem.validation([
          {
            path: 'body.locationIds',
            message: 'Choose at least one location or allow all locations',
            code: 'required',
          },
        ]);
      }
      nextScope = await assertActiveLocations(tx, tenantId, nextScope);
    }

    const now = new Date();
    const [updated] = await tx
      .update(memberships)
      .set({
        role: nextRole,
        status: nextStatus,
        allLocations: nextAllLocations,
        updatedAt: now,
        version: sql`${memberships.version} + 1`,
      })
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.id, membershipId)))
      .returning({ updatedAt: memberships.updatedAt });

    const scopeChanged = [...previousScope].sort().join() !== [...nextScope].sort().join();
    if (scopeChanged) {
      await tx
        .delete(membershipLocations)
        .where(
          and(
            eq(membershipLocations.tenantId, tenantId),
            eq(membershipLocations.membershipId, membershipId),
          ),
        );
      if (nextScope.length > 0) {
        await tx
          .insert(membershipLocations)
          .values(nextScope.map((locationId) => ({ tenantId, membershipId, locationId })));
      }
    }

    await this.audit.tenantEvent(tenantId, {
      action: 'member.updated',
      targetType: 'membership',
      targetId: membershipId,
      metadata: {
        role: current.role === nextRole ? undefined : { from: current.role, to: nextRole },
        status:
          current.status === nextStatus ? undefined : { from: current.status, to: nextStatus },
        allLocations: current.allLocations === nextAllLocations ? undefined : nextAllLocations,
        locationCount: scopeChanged ? nextScope.length : undefined,
      },
    });

    return this.toMember(
      {
        ...current,
        role: nextRole,
        status: nextStatus,
        allLocations: nextAllLocations,
        updatedAt: updated?.updatedAt ?? now,
      },
      nextScope,
    );
  }

  async listInvitations(
    query: PageQuery & { status?: InvitationStatus | undefined },
  ): Promise<{ items: InvitationBody[]; nextCursor: string | null }> {
    const tx = RequestContext.tx();
    const now = new Date();
    const conditions: SQL[] = [eq(invitations.tenantId, RequestContext.tenant().tenantId)];
    if (query.cursor !== undefined) {
      const before = decodeCursor(query.cursor);
      if (before === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(lt(invitations.id, before));
    }
    if (query.status === 'pending') {
      conditions.push(
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, now),
      );
    } else if (query.status === 'expired') {
      conditions.push(
        isNull(invitations.acceptedAt),
        isNull(invitations.revokedAt),
        lte(invitations.expiresAt, now),
      );
    } else if (query.status === 'accepted') {
      conditions.push(isNotNull(invitations.acceptedAt));
    } else if (query.status === 'revoked') {
      conditions.push(isNotNull(invitations.revokedAt));
    }
    const rows = await tx
      .select()
      .from(invitations)
      .where(and(...conditions))
      .orderBy(desc(invitations.id))
      .limit(query.limit + 1);
    const scopes = await this.invitationScopes(rows.map((row) => row.id));
    return toPage(
      rows,
      query.limit,
      (row) => toInvitation(row, scopes.get(row.id) ?? []),
      encodeCursor,
    );
  }

  async revokeInvitation(invitationId: string): Promise<InvitationBody> {
    const tx = RequestContext.tx();
    const { tenantId } = RequestContext.tenant();
    const row = (
      await tx
        .select()
        .from(invitations)
        .where(and(eq(invitations.tenantId, tenantId), eq(invitations.id, invitationId)))
        .for('update')
    )[0];
    if (row === undefined) throw problem.notFound('invitation');
    if (row.acceptedAt !== null || row.revokedAt !== null) {
      throw problem.conflict('invitation_not_pending', 'Only pending invitations can be revoked.');
    }
    const [revoked] = await tx
      .update(invitations)
      .set({ revokedAt: new Date(), revokedByUserId: RequestContext.auth().userId })
      .where(and(eq(invitations.tenantId, tenantId), eq(invitations.id, invitationId)))
      .returning();
    if (revoked === undefined) throw problem.notFound('invitation');
    await this.audit.tenantEvent(tenantId, {
      action: 'invitation.revoked',
      targetType: 'invitation',
      targetId: invitationId,
    });
    return toInvitation(
      revoked,
      (await this.invitationScopes([invitationId])).get(invitationId) ?? [],
    );
  }

  private async scopesFor(membershipIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (membershipIds.length === 0) return map;
    const rows = await RequestContext.tx()
      .select({
        membershipId: membershipLocations.membershipId,
        locationId: membershipLocations.locationId,
      })
      .from(membershipLocations)
      .where(
        and(
          eq(membershipLocations.tenantId, RequestContext.tenant().tenantId),
          inArray(membershipLocations.membershipId, membershipIds),
        ),
      );
    for (const row of rows)
      map.set(row.membershipId, [...(map.get(row.membershipId) ?? []), row.locationId]);
    return map;
  }

  private async invitationScopes(invitationIds: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (invitationIds.length === 0) return map;
    const rows = await RequestContext.tx()
      .select({
        invitationId: invitationLocations.invitationId,
        locationId: invitationLocations.locationId,
      })
      .from(invitationLocations)
      .where(
        and(
          eq(invitationLocations.tenantId, RequestContext.tenant().tenantId),
          inArray(invitationLocations.invitationId, invitationIds),
        ),
      );
    for (const row of rows)
      map.set(row.invitationId, [...(map.get(row.invitationId) ?? []), row.locationId]);
    return map;
  }

  private toMember(
    row: {
      id: string;
      userId: string;
      role: MemberBody['role'];
      status: MemberBody['status'];
      allLocations: boolean;
      createdAt: Date;
      updatedAt: Date;
      email: string;
      displayName: string;
    },
    locationIds: string[],
  ): MemberBody {
    return {
      membershipId: row.id,
      userId: row.userId,
      email: row.email,
      displayName: row.displayName,
      role: row.role,
      status: row.status,
      allLocations: row.allLocations,
      locationIds,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
