CREATE TABLE "campaign_prizes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"stock_total" integer NOT NULL,
	"stock_remaining" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_prizes_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "campaign_prizes_stock_check" CHECK (stock_total >= 0 and stock_remaining >= 0 and stock_remaining <= stock_total)
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"name" text NOT NULL,
	"game_type" text NOT NULL,
	"game_schema_version" integer NOT NULL,
	"config" jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"demo_mode" boolean DEFAULT true NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaigns_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "campaigns_status_check" CHECK (status in ('draft', 'published', 'paused', 'ended')),
	CONSTRAINT "campaigns_game_type_check" CHECK (game_type in ('spin-win')),
	CONSTRAINT "campaigns_window_check" CHECK (starts_at is null or ends_at is null or ends_at > starts_at),
	CONSTRAINT "campaigns_version_check" CHECK (version >= 1),
	CONSTRAINT "campaigns_demo_only_check" CHECK (demo_mode)
);
--> statement-breakpoint
CREATE TABLE "game_outcomes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"slice_id" text NOT NULL,
	"slice_index" integer NOT NULL,
	"drawn_slice_id" text NOT NULL,
	"fallback_applied" boolean NOT NULL,
	"prize_id" uuid,
	"prize_name" text,
	"demo" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_outcomes_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "game_outcomes_prize_check" CHECK ((prize_id is null) = (prize_name is null)),
	CONSTRAINT "game_outcomes_demo_only_check" CHECK (demo)
);
--> statement-breakpoint
CREATE TABLE "game_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"qr_code_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"device_hash" "bytea" NOT NULL,
	"play_date" date NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "game_sessions_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "game_sessions_status_check" CHECK (status in ('started', 'completed')),
	CONSTRAINT "game_sessions_completed_check" CHECK ((status = 'completed') = (completed_at is not null))
);
--> statement-breakpoint
CREATE TABLE "qr_codes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qr_codes_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "qr_codes_status_check" CHECK (status in ('active', 'disabled')),
	CONSTRAINT "qr_codes_version_check" CHECK (version >= 1)
);
--> statement-breakpoint
ALTER TABLE "campaign_prizes" ADD CONSTRAINT "campaign_prizes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_prizes" ADD CONSTRAINT "campaign_prizes_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_location_fk" FOREIGN KEY ("tenant_id","location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD CONSTRAINT "game_outcomes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD CONSTRAINT "game_outcomes_session_fk" FOREIGN KEY ("tenant_id","session_id") REFERENCES "public"."game_sessions"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD CONSTRAINT "game_outcomes_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_outcomes" ADD CONSTRAINT "game_outcomes_prize_fk" FOREIGN KEY ("tenant_id","prize_id") REFERENCES "public"."campaign_prizes"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_qr_code_fk" FOREIGN KEY ("tenant_id","qr_code_id") REFERENCES "public"."qr_codes"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_location_fk" FOREIGN KEY ("tenant_id","location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_location_fk" FOREIGN KEY ("tenant_id","location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campaign_prizes_campaign_idx" ON "campaign_prizes" USING btree ("tenant_id","campaign_id");--> statement-breakpoint
CREATE INDEX "campaigns_location_idx" ON "campaigns" USING btree ("tenant_id","location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_outcomes_session_key" ON "game_outcomes" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "game_outcomes_campaign_idx" ON "game_outcomes" USING btree ("tenant_id","campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_sessions_daily_limit_key" ON "game_sessions" USING btree ("campaign_id","device_hash","play_date");--> statement-breakpoint
CREATE INDEX "game_sessions_campaign_idx" ON "game_sessions" USING btree ("tenant_id","campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "qr_codes_code_key" ON "qr_codes" USING btree ("code");--> statement-breakpoint
CREATE INDEX "qr_codes_campaign_idx" ON "qr_codes" USING btree ("tenant_id","campaign_id");--> statement-breakpoint

-- ── Tenant isolation policies (hand-written; same rule as migration 0001) ──────────────────────
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON campaigns
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE campaign_prizes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON campaign_prizes
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE qr_codes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON qr_codes
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE game_sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON game_sessions
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE game_outcomes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON game_outcomes
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint

-- ── Outcomes are append-only: a stored result can be read again, never changed ────────────────
REVOKE UPDATE, DELETE, TRUNCATE ON game_outcomes FROM qbuzz_app;
--> statement-breakpoint
CREATE TRIGGER game_outcomes_append_only
  BEFORE UPDATE OR DELETE ON game_outcomes
  FOR EACH ROW EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint

-- ── Public QR resolver: code → tenant, so the API can set the tenant context and read the QR
-- code, campaign and play data under RLS. Returns ids only; runs with the owner's rights.
CREATE OR REPLACE FUNCTION app.resolve_qr_code(p_code text)
  RETURNS TABLE (qr_code_id uuid, tenant_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT q.id, q.tenant_id FROM qr_codes q WHERE q.code = p_code
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.resolve_qr_code(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.resolve_qr_code(text) TO qbuzz_app;
--> statement-breakpoint
CREATE TRIGGER game_outcomes_no_truncate
  BEFORE TRUNCATE ON game_outcomes
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_mutation();
