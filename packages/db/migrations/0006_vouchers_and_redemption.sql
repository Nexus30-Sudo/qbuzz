CREATE TABLE "issued_rewards" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"outcome_id" uuid NOT NULL,
	"prize_id" uuid NOT NULL,
	"prize_name" text NOT NULL,
	"issued_location_id" uuid NOT NULL,
	"code_hash" "bytea" NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"demo" boolean NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"redeemed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issued_rewards_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "issued_rewards_status_check" CHECK (status in ('issued', 'redeemed')),
	CONSTRAINT "issued_rewards_redeemed_check" CHECK ((status = 'redeemed') = (redeemed_at is not null)),
	CONSTRAINT "issued_rewards_code_hash_check" CHECK (octet_length(code_hash) = 32),
	CONSTRAINT "issued_rewards_expiry_check" CHECK (expires_at > created_at),
	CONSTRAINT "issued_rewards_version_check" CHECK (version >= 1),
	CONSTRAINT "issued_rewards_demo_only_check" CHECK (demo)
);
--> statement-breakpoint
CREATE TABLE "redemption_void_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"redemption_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemption_void_requests_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "redemption_void_requests_status_check" CHECK (status in ('pending', 'approved', 'rejected')),
	CONSTRAINT "redemption_void_requests_decision_check" CHECK ((status = 'pending') = (decided_by_user_id is null) and (status = 'pending') = (decided_at is null)),
	CONSTRAINT "redemption_void_requests_reason_check" CHECK (char_length(reason) between 3 and 300),
	CONSTRAINT "redemption_void_requests_note_check" CHECK (decision_note is null or char_length(decision_note) between 1 and 300),
	CONSTRAINT "redemption_void_requests_version_check" CHECK (version >= 1)
);
--> statement-breakpoint
CREATE TABLE "redemptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"reward_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"redeemed_by_user_id" uuid NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"demo" boolean NOT NULL,
	"voided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemptions_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "redemptions_tenant_id_id_location_id_key" UNIQUE("tenant_id","id","location_id"),
	CONSTRAINT "redemptions_status_check" CHECK (status in ('completed', 'voided')),
	CONSTRAINT "redemptions_voided_check" CHECK ((status = 'voided') = (voided_at is not null)),
	CONSTRAINT "redemptions_demo_only_check" CHECK (demo)
);
--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_outcome_fk" FOREIGN KEY ("tenant_id","outcome_id") REFERENCES "public"."game_outcomes"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_prize_fk" FOREIGN KEY ("tenant_id","prize_id") REFERENCES "public"."campaign_prizes"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issued_rewards" ADD CONSTRAINT "issued_rewards_location_fk" FOREIGN KEY ("tenant_id","issued_location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_void_requests" ADD CONSTRAINT "redemption_void_requests_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_void_requests" ADD CONSTRAINT "redemption_void_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_void_requests" ADD CONSTRAINT "redemption_void_requests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemption_void_requests" ADD CONSTRAINT "redemption_void_requests_redemption_fk" FOREIGN KEY ("tenant_id","redemption_id","location_id") REFERENCES "public"."redemptions"("tenant_id","id","location_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_redeemed_by_user_id_users_id_fk" FOREIGN KEY ("redeemed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_reward_fk" FOREIGN KEY ("tenant_id","reward_id") REFERENCES "public"."issued_rewards"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_location_fk" FOREIGN KEY ("tenant_id","location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issued_rewards_outcome_key" ON "issued_rewards" USING btree ("outcome_id");--> statement-breakpoint
CREATE UNIQUE INDEX "issued_rewards_code_hash_key" ON "issued_rewards" USING btree ("tenant_id","code_hash");--> statement-breakpoint
CREATE INDEX "issued_rewards_campaign_idx" ON "issued_rewards" USING btree ("tenant_id","campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "redemption_void_requests_one_pending_key" ON "redemption_void_requests" USING btree ("tenant_id","redemption_id") WHERE status = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "redemption_void_requests_one_approved_key" ON "redemption_void_requests" USING btree ("tenant_id","redemption_id") WHERE status = 'approved';--> statement-breakpoint
CREATE INDEX "redemption_void_requests_status_idx" ON "redemption_void_requests" USING btree ("tenant_id","status","id");--> statement-breakpoint
CREATE INDEX "redemption_void_requests_redemption_idx" ON "redemption_void_requests" USING btree ("tenant_id","redemption_id");--> statement-breakpoint
CREATE UNIQUE INDEX "redemptions_one_live_per_reward_key" ON "redemptions" USING btree ("tenant_id","reward_id") WHERE status = 'completed';--> statement-breakpoint
CREATE INDEX "redemptions_location_idx" ON "redemptions" USING btree ("tenant_id","location_id","id");--> statement-breakpoint

-- ── Tenant isolation policies (hand-written; same rule as migration 0001) ──────────────────────
ALTER TABLE issued_rewards ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON issued_rewards
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE redemptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON redemptions
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE redemption_void_requests ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON redemption_void_requests
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint

-- ── The runtime role may change only state columns ─────────────────────────────────────────────
-- A voucher's prize, code hash, expiry and branch, and a redemption's voucher, branch and staff
-- member, are written once at insert and can never be edited (the plan: "cashier cannot edit
-- reward value"; "an issued reward cannot be silently invalidated").
REVOKE UPDATE ON issued_rewards FROM qbuzz_app;
--> statement-breakpoint
GRANT UPDATE (status, redeemed_at, version, updated_at) ON issued_rewards TO qbuzz_app;
--> statement-breakpoint
REVOKE UPDATE ON redemptions FROM qbuzz_app;
--> statement-breakpoint
GRANT UPDATE (status, voided_at, updated_at) ON redemptions TO qbuzz_app;
--> statement-breakpoint
REVOKE UPDATE ON redemption_void_requests FROM qbuzz_app;
--> statement-breakpoint
GRANT UPDATE (status, decided_by_user_id, decided_at, decision_note, version, updated_at)
  ON redemption_void_requests TO qbuzz_app;
--> statement-breakpoint

-- ── Reward records are kept: never deleted, by the app or anyone else ─────────────────────────
CREATE OR REPLACE FUNCTION app.reject_delete() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  RAISE EXCEPTION '% rows are kept for reconciliation and cannot be deleted', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON issued_rewards, redemptions, redemption_void_requests FROM qbuzz_app;
--> statement-breakpoint
-- Statement-level, so even a DELETE that matches no rows is refused (and so is TRUNCATE).
CREATE TRIGGER issued_rewards_keep
  BEFORE DELETE OR TRUNCATE ON issued_rewards
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_delete();
--> statement-breakpoint
CREATE TRIGGER redemptions_keep
  BEFORE DELETE OR TRUNCATE ON redemptions
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_delete();
--> statement-breakpoint
CREATE TRIGGER redemption_void_requests_keep
  BEFORE DELETE OR TRUNCATE ON redemption_void_requests
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_delete();
