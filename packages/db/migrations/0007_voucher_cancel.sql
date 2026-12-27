ALTER TABLE "issued_rewards" DROP CONSTRAINT "issued_rewards_status_check";--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "cancelled_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD COLUMN "cancel_note" text;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_cancelled_by_user_id_users_id_fk" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "issued_rewards_location_created_idx" ON "issued_rewards" USING btree ("tenant_id","issued_location_id","created_at");--> statement-breakpoint
CREATE INDEX "redemptions_location_created_idx" ON "redemptions" USING btree ("tenant_id","location_id","created_at");--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_cancelled_check" CHECK ((status = 'cancelled') = (cancelled_at is not null) and (status = 'cancelled') = (cancelled_by_user_id is not null) and (status = 'cancelled') = (cancel_reason is not null));--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_cancel_reason_check" CHECK (cancel_reason is null or cancel_reason in ('misuse', 'mistake', 'customer_request', 'other'));--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_cancel_note_check" CHECK (cancel_note is null or (cancel_reason is not null and char_length(cancel_note) between 1 and 300));--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_status_check" CHECK (status in ('issued', 'redeemed', 'cancelled'));--> statement-breakpoint

-- ── Cancelling an unused voucher (hand-written) ────────────────────────────────────────────────
-- The runtime role may fill in the cancel columns and nothing more: a voucher's prize, code hash,
-- expiry and branch stay write-once (migration 0006).
GRANT UPDATE (cancelled_at, cancelled_by_user_id, cancel_reason, cancel_note)
  ON issued_rewards TO qbuzz_app;
--> statement-breakpoint
-- Held by the database, not only the API: only an unused voucher can be cancelled, and a cancelled
-- voucher never changes again (no un-cancelling, no redeeming).
CREATE OR REPLACE FUNCTION app.guard_voucher_cancel() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'voucher % was cancelled and cannot change', OLD.id
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.status = 'cancelled' AND OLD.status <> 'issued' THEN
    RAISE EXCEPTION 'voucher % is not unused, so it cannot be cancelled', OLD.id
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER issued_rewards_cancel_guard
  BEFORE UPDATE ON issued_rewards
  FOR EACH ROW EXECUTE FUNCTION app.guard_voucher_cancel();
