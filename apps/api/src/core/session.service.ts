import { Inject, Injectable } from '@nestjs/common';
import { generateToken, hashToken } from '@qbuzz/auth';
import type { ClientApp } from '@qbuzz/contracts';
import { newId, sessions, users, type Database, type Transaction } from '@qbuzz/db';
import { and, eq, isNull } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { APP_CONFIG, SESSION_POLICIES, type AppConfig } from '../config/config.js';
import { DB } from '../database/database.module.js';
import { problem } from '../common/problem.js';
import { sessionCookieName, truncate } from '../common/http.js';
import type { AuthState } from '../common/request-context.js';

const TOUCH_INTERVAL_MS = 60_000;

@Injectable()
export class SessionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Creates a session inside the caller's transaction and returns the raw token (stored hashed). */
  async create(
    tx: Transaction,
    input: { userId: string; client: ClientApp; ip: string | null; userAgent: string | null },
  ): Promise<{ id: string; token: string; expiresAt: Date }> {
    const policy = SESSION_POLICIES[input.client];
    const now = Date.now();
    const token = generateToken();
    const id = newId();
    const expiresAt = new Date(now + policy.absoluteMs);
    await tx.insert(sessions).values({
      id,
      userId: input.userId,
      tokenHash: hashToken(token),
      client: input.client,
      expiresAt,
      idleExpiresAt: new Date(Math.min(now + policy.idleMs, expiresAt.getTime())),
      ipAddress: input.ip,
      userAgent: truncate(input.userAgent ?? undefined),
    });
    return { id, token, expiresAt };
  }

  setCookie(response: Response, client: ClientApp, token: string, expiresAt: Date): void {
    response.cookie(sessionCookieName(client, this.config.cookieSecure), token, {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: '/',
      expires: expiresAt,
    });
  }

  clearCookie(response: Response, client: ClientApp): void {
    response.clearCookie(sessionCookieName(client, this.config.cookieSecure), {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: '/',
    });
  }

  /**
   * Validates the client's session cookie. Throws 401 for any failure without saying which check
   * failed. Extends the idle window at most once a minute.
   */
  async authenticate(request: Request, client: ClientApp): Promise<AuthState> {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const token = cookies?.[sessionCookieName(client, this.config.cookieSecure)];
    if (typeof token !== 'string' || token.length < 20 || token.length > 200)
      throw problem.unauthenticated();

    const rows = await this.db
      .select({
        id: sessions.id,
        userId: sessions.userId,
        client: sessions.client,
        expiresAt: sessions.expiresAt,
        idleExpiresAt: sessions.idleExpiresAt,
        lastSeenAt: sessions.lastSeenAt,
        revokedAt: sessions.revokedAt,
        email: users.email,
        displayName: users.displayName,
        userStatus: users.status,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.tokenHash, hashToken(token)))
      .limit(1);
    const row = rows[0];
    const now = new Date();
    if (
      row === undefined ||
      row.revokedAt !== null ||
      row.expiresAt <= now ||
      row.idleExpiresAt <= now ||
      row.client !== client ||
      row.userStatus !== 'active'
    ) {
      throw problem.unauthenticated();
    }

    if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      const idleExpiresAt = new Date(
        Math.min(now.getTime() + SESSION_POLICIES[client].idleMs, row.expiresAt.getTime()),
      );
      await this.db
        .update(sessions)
        .set({ lastSeenAt: now, idleExpiresAt })
        .where(eq(sessions.id, row.id));
    }

    return {
      userId: row.userId,
      sessionId: row.id,
      client,
      email: row.email,
      displayName: row.displayName,
      sessionExpiresAt: row.expiresAt,
    };
  }

  async revoke(tx: Transaction, sessionId: string, reason: string): Promise<void> {
    await tx
      .update(sessions)
      .set({ revokedAt: new Date(), revokeReason: reason })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
  }
}
