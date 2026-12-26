import type { OutboxHandler } from './dispatcher.js';

/**
 * Registered outbox consumers, keyed by event type.
 *
 * Phase 0 ships the dispatcher only. Phase 1 adds consumers here, for example:
 * - analytics projection for game/reward events (M15),
 * - invitation and reward notifications once an e-mail/SMS provider is approved (M14),
 * - webhook delivery (M17).
 * Events without a consumer are acknowledged (marked processed) so they do not loop.
 */
export function createHandlers(): Map<string, OutboxHandler> {
  return new Map<string, OutboxHandler>();
}
