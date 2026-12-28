CREATE TABLE "prize_budget_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"prize_id" uuid NOT NULL,
	"issued_reward_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prize_budget_entries_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "prize_budget_entries_issued_reward_key" UNIQUE("issued_reward_id"),
	CONSTRAINT "prize_budget_entries_amount_check" CHECK (amount_minor between 0 and 10000000),
	CONSTRAINT "prize_budget_entries_currency_check" CHECK (currency ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "campaign_prizes" ADD COLUMN "unit_cost_minor" integer;--> statement-breakpoint
ALTER TABLE "campaigns" ADD COLUMN "prize_budget_minor" integer;--> statement-breakpoint
ALTER TABLE "prize_budget_entries" ADD CONSTRAINT "prize_budget_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prize_budget_entries" ADD CONSTRAINT "prize_budget_entries_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prize_budget_entries" ADD CONSTRAINT "prize_budget_entries_prize_fk" FOREIGN KEY ("tenant_id","prize_id") REFERENCES "public"."campaign_prizes"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prize_budget_entries" ADD CONSTRAINT "prize_budget_entries_reward_fk" FOREIGN KEY ("tenant_id","issued_reward_id") REFERENCES "public"."issued_rewards"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prize_budget_entries_campaign_idx" ON "prize_budget_entries" USING btree ("tenant_id","campaign_id");--> statement-breakpoint
ALTER TABLE "campaign_prizes" ADD CONSTRAINT "campaign_prizes_unit_cost_check" CHECK (unit_cost_minor is null or unit_cost_minor between 0 and 10000000);--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_prize_budget_check" CHECK (prize_budget_minor is null or prize_budget_minor between 100 and 1000000000);-- Hand-written: tenant isolation and append-only, as for every ledger (see roles.ts).
ALTER TABLE prize_budget_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON prize_budget_entries
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON prize_budget_entries FROM qbuzz_app;
--> statement-breakpoint
CREATE TRIGGER prize_budget_entries_append_only
  BEFORE UPDATE OR DELETE ON prize_budget_entries
  FOR EACH ROW EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint
CREATE TRIGGER prize_budget_entries_no_truncate
  BEFORE TRUNCATE ON prize_budget_entries
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_mutation();
