-- Enforce append-only semantics on the tamper-evident audit_events table
-- for the least-privileged runtime database role (controlmatrix_app).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlmatrix_app') THEN
    REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "audit_events" FROM controlmatrix_app;
  END IF;
END
$$;
