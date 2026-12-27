CREATE TABLE "feedback_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"rating" smallint NOT NULL,
	"recommend" smallint,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_entries_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "feedback_entries_session_key" UNIQUE("session_id"),
	CONSTRAINT "feedback_entries_rating_check" CHECK (rating between 1 and 5),
	CONSTRAINT "feedback_entries_recommend_check" CHECK (recommend is null or recommend between 0 and 10),
	CONSTRAINT "feedback_entries_comment_check" CHECK (comment is null or (char_length(comment) between 1 and 500))
);
--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "review_url" text;--> statement-breakpoint
ALTER TABLE "feedback_entries" ADD CONSTRAINT "feedback_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_entries" ADD CONSTRAINT "feedback_entries_session_fk" FOREIGN KEY ("tenant_id","session_id") REFERENCES "public"."game_sessions"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_entries" ADD CONSTRAINT "feedback_entries_campaign_fk" FOREIGN KEY ("tenant_id","campaign_id") REFERENCES "public"."campaigns"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_entries" ADD CONSTRAINT "feedback_entries_location_fk" FOREIGN KEY ("tenant_id","location_id") REFERENCES "public"."locations"("tenant_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_entries_location_idx" ON "feedback_entries" USING btree ("tenant_id","location_id","id");--> statement-breakpoint
CREATE INDEX "feedback_entries_campaign_idx" ON "feedback_entries" USING btree ("tenant_id","campaign_id","id");--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_review_url_check" CHECK (review_url is null or (review_url like 'https://%' and char_length(review_url) <= 500));--> statement-breakpoint

-- ── Tenant isolation policy (hand-written; same rule as migration 0001) ────────────────────────
ALTER TABLE feedback_entries ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON feedback_entries
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint

-- ── What a customer said is never edited or removed by the application ───────────────────────
REVOKE UPDATE, DELETE, TRUNCATE ON feedback_entries FROM qbuzz_app;
--> statement-breakpoint
CREATE TRIGGER feedback_entries_append_only
  BEFORE UPDATE OR DELETE ON feedback_entries
  FOR EACH ROW EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint
CREATE TRIGGER feedback_entries_no_truncate
  BEFORE TRUNCATE ON feedback_entries
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_mutation();
