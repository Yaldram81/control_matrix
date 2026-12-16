# ADR-0003: Multi-Tenancy Isolation & Tamper-Evident Audit Trail

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
As a multi-tenant commercial SaaS platform serving internal and external auditors, ControlMatrix must guarantee strict tenant data isolation and provide tamper-evident audit logs for every GRC state change.

## Decision
1. **Application-enforced tenant scoping**: Every tenant-owned table includes `tenant_id` (UUID). All service queries filter explicitly by `auth.tenantId` derived solely from the server-side session (never from client input). Cross-entity references (owners, risk-control links) verify tenant membership before writes.
2. **Least-privilege DB roles**:
   - `controlmatrix_migrator` owns the schema and runs Prisma migrations.
   - `controlmatrix_app` has DML-only privileges at runtime, and has `UPDATE` and `DELETE` explicitly revoked on `audit_events`.
3. **Hash-chained audit trail**: Every state change writes an `AuditEvent` inside the same database transaction, serialised per tenant via `pg_advisory_xact_lock`. Each event stores `seq`, `prev_hash`, and `hash = SHA-256(canonicalJson(event))`. Auditors can verify chain integrity at any time via `GET /api/audit-events/verify`.

## Follow-ups
- Add PostgreSQL Row-Level Security (RLS) policies on all tenant tables (`SET LOCAL app.tenant_id = ...`) as defence-in-depth before GA.
- Add periodic external anchoring (WORM object storage / KMS signing of daily chain heads) for external-auditor reliance.
