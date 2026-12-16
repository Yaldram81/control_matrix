-- Defence-in-depth PostgreSQL Row-Level Security (RLS) on tenant-scoped tables.
-- When a transaction sets `SELECT set_config('app.current_tenant_id', '<uuid>', true)`,
-- PostgreSQL enforces strict tenant isolation at the storage engine layer even if an
-- application query omits `WHERE tenant_id = ...`.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'org_entities',
    'business_processes',
    'risks',
    'controls',
    'control_tests',
    'issues',
    'evidences',
    'evidence_requests',
    'data_connectors',
    'data_snapshots',
    'monitor_rules',
    'rule_runs',
    'monitor_exceptions',
    'kris',
    'attestation_campaigns',
    'audit_engagements',
    'policies',
    'policy_exceptions',
    'vendors',
    'vendor_assessments',
    'regulatory_updates',
    'external_auditor_grants',
    'ai_interaction_logs',
    'audit_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (
         NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
         OR tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
       )',
      tbl
    );
  END LOOP;
END
$$;
