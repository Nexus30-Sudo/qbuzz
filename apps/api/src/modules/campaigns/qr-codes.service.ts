import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { QrCode, QrCodeStatus } from '@qbuzz/contracts';
import { newId, qrCodes } from '@qbuzz/db';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { isUniqueViolation } from '../../common/pg-errors.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { AuditService } from '../../core/audit.service.js';
import { CampaignsService } from './campaigns.service.js';

type QrCodeBody = z.input<typeof QrCode>;

function toQrCode(row: typeof qrCodes.$inferSelect): QrCodeBody {
  return {
    id: row.id,
    tenantId: row.tenantId,
    campaignId: row.campaignId,
    locationId: row.locationId,
    code: row.code,
    label: row.label,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 128 random bits: codes cannot be guessed or enumerated. */
function newCode(): string {
  return randomBytes(16).toString('base64url');
}

@Injectable()
export class QrCodesService {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly audit: AuditService,
  ) {}

  async list(campaignId: string): Promise<{ items: QrCodeBody[] }> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    await this.campaigns.findVisible(tx, principal, campaignId);
    const rows = await tx
      .select()
      .from(qrCodes)
      .where(and(eq(qrCodes.tenantId, principal.tenantId), eq(qrCodes.campaignId, campaignId)))
      .orderBy(asc(qrCodes.id));
    return { items: rows.map(toQrCode) };
  }

  /** The code is placed at the campaign's location. */
  async create(campaignId: string, label: string): Promise<QrCodeBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    const campaign = await this.campaigns.findVisible(tx, principal, campaignId);
    if (campaign.status === 'ended') {
      throw problem.conflict(
        'campaign_ended',
        'This campaign has ended, so it cannot get new QR codes.',
      );
    }

    const id = newId();
    let row: typeof qrCodes.$inferSelect | undefined;
    try {
      [row] = await tx
        .insert(qrCodes)
        .values({
          id,
          tenantId: principal.tenantId,
          campaignId,
          locationId: campaign.locationId,
          code: newCode(),
          label,
        })
        .returning();
    } catch (error) {
      // A 128-bit collision is practically impossible; fail loudly rather than retry silently.
      if (isUniqueViolation(error, 'qr_codes_code_key'))
        throw problem.conflict('qr_code_collision', 'Please try again.');
      throw error;
    }
    if (row === undefined) throw new Error('QR code insert returned no row');

    await this.audit.tenantEvent(principal.tenantId, {
      action: 'qr_code.created',
      targetType: 'qr_code',
      targetId: id,
      locationId: campaign.locationId,
      metadata: { campaignId },
    });
    return toQrCode(row);
  }

  async setStatus(
    campaignId: string,
    qrCodeId: string,
    expectedVersion: number,
    status: QrCodeStatus,
  ): Promise<QrCodeBody> {
    const tx = RequestContext.tx();
    const principal = RequestContext.tenant();
    await this.campaigns.findVisible(tx, principal, campaignId);
    const where = and(
      eq(qrCodes.tenantId, principal.tenantId),
      eq(qrCodes.campaignId, campaignId),
      eq(qrCodes.id, qrCodeId),
    );
    const [row] = await tx
      .update(qrCodes)
      .set({ status, version: sql`${qrCodes.version} + 1`, updatedAt: new Date() })
      .where(and(where, eq(qrCodes.version, expectedVersion)))
      .returning();
    if (row === undefined) {
      const exists = await tx.select({ id: qrCodes.id }).from(qrCodes).where(where).limit(1);
      throw exists.length === 0 ? problem.notFound('qr_code') : problem.preconditionFailed();
    }

    await this.audit.tenantEvent(principal.tenantId, {
      action: status === 'disabled' ? 'qr_code.disabled' : 'qr_code.enabled',
      targetType: 'qr_code',
      targetId: qrCodeId,
      locationId: row.locationId,
      metadata: { campaignId, version: row.version },
    });
    return toQrCode(row);
  }
}
