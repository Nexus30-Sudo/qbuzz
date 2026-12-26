-- Row-level security, privileges and integrity guards (hand-written; reviewed like code).
--
-- Model: the API and worker connect as qbuzz_app (no superuser, no BYPASSRLS, not an owner).
-- Each request runs in a transaction that sets app.tenant_id / app.user_id with set_config(..., true).
-- Tenant-owned rows are visible and writable only when tenant_id matches app.tenant_id.
-- With no context set, tenant tables return no rows (deny by default).

CREATE SCHEMA IF NOT EXISTS app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO qbuzz_app;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.current_user_id() RETURNS uuid
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint

-- ── Tenant isolation policies ─────────────────────────────────────────────────────────────────
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON locations
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON memberships
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
-- A signed-in user may read their own memberships in every tenant (tenant switcher, session).
CREATE POLICY member_self_read ON memberships FOR SELECT
  USING (user_id = app.current_user_id());
--> statement-breakpoint
ALTER TABLE membership_locations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON membership_locations
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
CREATE POLICY member_self_read ON membership_locations FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.id = membership_locations.membership_id AND m.user_id = app.current_user_id()
  ));
--> statement-breakpoint
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON invitations
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE invitation_locations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON invitation_locations
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON audit_events
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
--> statement-breakpoint

-- ── Privileges for the runtime role ───────────────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO qbuzz_app;
--> statement-breakpoint
-- Tables created by later migrations (run by the owner role) get the same grants automatically.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO qbuzz_app;
--> statement-breakpoint
-- Audit logs are append-only for the application.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events, platform_audit_events FROM qbuzz_app;
--> statement-breakpoint

-- ── Append-only guard (blocks even the owner unless the trigger is deliberately dropped) ──────
CREATE OR REPLACE FUNCTION app.reject_mutation() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
CREATE TRIGGER audit_events_append_only
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_events_no_truncate
  BEFORE TRUNCATE ON audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint
CREATE TRIGGER platform_audit_events_append_only
  BEFORE UPDATE OR DELETE ON platform_audit_events
  FOR EACH ROW EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint
CREATE TRIGGER platform_audit_events_no_truncate
  BEFORE TRUNCATE ON platform_audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION app.reject_mutation();
--> statement-breakpoint

-- ── Narrow lookups that must work before a tenant context exists ──────────────────────────────
-- Resolves an invitation token hash to its tenant so the API can then set the tenant context and
-- read the invitation under RLS. Returns ids only; runs with the owner's rights (SECURITY DEFINER).
CREATE OR REPLACE FUNCTION app.find_invitation_by_token(p_token_hash bytea)
  RETURNS TABLE (invitation_id uuid, tenant_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT i.id, i.tenant_id FROM invitations i WHERE i.token_hash = p_token_hash
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app.find_invitation_by_token(bytea) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.find_invitation_by_token(bytea) TO qbuzz_app;
