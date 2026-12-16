# ControlMatrix — Security Verification Plan

This document tracks the security controls implemented in the Phase 1 skeleton and the remaining items marked `TODO(security)` for subsequent milestones.

## 1. Authentication, Passwords & Session Management
- [x] **Argon2id password hashing** (`apps/api/src/auth/password.ts`) with per-user salts (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`).
- [x] **Password strength policy** (`packages/shared/src/schemas.ts`, `apps/api/src/auth/password.ts`): minimum 12 chars, max 128 chars, all character types allowed, evaluated with `zxcvbn` (score ≥ 3, user context rejected).
- [x] **Timing equalisation** (`burnPasswordCheck`) on unknown-account logins.
- [x] **Server-side opaque sessions** (`apps/api/src/auth/session.service.ts`): SHA-256 hashed tokens, `HttpOnly`, `SameSite=Strict`, `__Host-` prefix when `COOKIE_SECURE=true`, idle & absolute expiry enforced.
- [x] **Session invalidation**: logout revokes the session; deactivation or role change (`apps/api/src/users/users.module.ts`) revokes all sessions for the user.
- [x] **Fail-closed global auth guard** (`SessionAuthGuard` registered as `APP_GUARD`); routes require auth unless explicitly decorated `@Public()`.
- [x] **Rate limiting** (`ThrottlerGuard` globally at 300 req/min; `/auth/login` and `/auth/register` tightened to 10 req/min).
- [x] **No hardcoded secrets** (`apps/api/src/config.ts`, `infra/docker-compose.yml`, `infra/db/bootstrap.sql`).

## 2. CSRF, Headers & Frontend Security
- [x] **Double-submit CSRF protection** (`CsrfGuard` as `APP_GUARD`) enforced on every `POST`, `PATCH`, `DELETE`, including `/auth/login` and `/auth/register`, using constant-time comparison (`crypto.timingSafeEqual`).
- [x] **BFF proxy** (`apps/web/next.config.ts`) proxies `/api/*` server-side; browser never holds API tokens in `localStorage`/`sessionStorage`.
- [x] **Strict CSP with per-request nonces** (`apps/web/middleware.ts`), zero inline `style` attributes in JSX, no `dangerouslySetInnerHTML`, no `innerHTML`, no `alert()`/`confirm()`/`prompt()`.
- [x] **Security headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cache-Control: no-store`, strict CORS allow-list (wildcards rejected at startup), HTTP method allow-list (rejects `TRACE`, `PUT`, etc.).
- [x] **PII masking**: email addresses masked in UI labels (`maskEmail` in `apps/web/src/lib/api.ts`).
- [x] **Clean logout**: clears React state and forces a full reload to `/login`.

## 3. Authorization, Database & Auditability
- [x] **RBAC enforcement** (`PermissionsGuard` + `@RequirePermissions`) on every endpoint; tenant scoping on every query.
- [x] **Allow-list input validation** (`ZodValidationPipe` with `.strict()` schemas rejecting unknown fields / mass assignment).
- [x] **Parameterized queries only** via Prisma ORM; no string-concatenated SQL.
- [x] **Least-privilege DB roles** (`infra/db/bootstrap.sql`): `controlmatrix_app` has DML-only access; `UPDATE`/`DELETE` revoked on `audit_events` in migration `0002`.
- [x] **Generic error responses** (`AllExceptionsFilter`): never exposes SQL/Prisma internals or stack traces to clients.
- [x] **Loopback-only binding** in dev/test (`127.0.0.1` for API, web, and Docker Postgres).
- [x] **Tamper-evident audit trail** (`AuditService` + `audit-hash.ts`): SHA-256 hash chain with verification endpoint.

## 4. Tracked `TODO(security)` Backlog (Pre-Production)
- [ ] Enforce TLS & client-certificate mTLS for DB connections in production (`infra/db/bootstrap.sql`).
- [ ] Remove `CREATEDB` from `controlmatrix_migrator` in production (`infra/db/bootstrap.sql`).
- [ ] Email verification on tenant signup & one-time invite links for admin-added users (`auth.service.ts`, `users.module.ts`).
- [ ] MFA (TOTP / WebAuthn), per-account lockout/backoff, and SSO (SAML 2.0 / OIDC) (`auth.service.ts`).
- [ ] Breached-password checks via HIBP k-anonymity API (`password.ts`).
- [ ] Redis-backed rate limiting for multi-replica deployments (`app.module.ts`).
- [x] **Evidence Vault upload hardening** (`apps/api/src/evidence/file-validator.ts`, `evidence.service.ts`): allow-listed extensions (`PDF`, `PNG`, `JPEG`, `CSV`, `TXT`), server-side magic-byte inspection, 10 MB size cap, UUID filenames stored outside web root with strict `path.resolve` + trailing-sep boundary check, SHA-256 sealing & integrity check on download, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, CSRF protection.
- [x] **Segregation of Duties (SoD)** (`tests.service.ts`, `engagements.service.ts`, `policies.module.ts`): preparers cannot approve their own control tests or audit workpapers; requesters cannot approve their own policy waivers; approved tests & workpapers are locked.
- [x] **CCM & Attestation Integrity** (`ccm.service.ts`, `attestations.module.ts`): SHA-256 sealing of ingested data snapshots, CCM run lineage, and SOX 302 attestation responses; pure deterministic analytic evaluation with zero dynamic code eval.
- [x] **PostgreSQL Row-Level Security (RLS)** (`0008_tenant_rls/migration.sql`, `PrismaService.withTenantRls`): defence-in-depth tenant isolation enabled across 24 tenant-owned tables.
- [x] **External Auditor Isolation** (`portal.module.ts`): dedicated `EXTERNAL_AUDITOR` read-only role gated by non-expired, non-revoked `ExternalAuditorGrant`; revoking a grant immediately terminates all sessions for that user.
- [x] **Responsible-AI Governance (ISO 42001)** (`ai.service.ts`): strictly tenant-isolated queries, `aiGenerated: true` labelling, source citations, human-in-the-loop approval before writes, and full interaction audit trail (`ai_interaction_logs` + `audit_events`).
- [x] **CSV Formula Injection protection** (`apps/api/src/common/csv.ts`, `rcm.module.ts`): cells beginning with `=`, `+`, `-`, `@`, `\t`, `\r` are neutralized on export; RFC 4180 parser enforces row-count caps and strict Zod schema validation on import.
- [ ] Malware scanning (antivirus API / sandboxed ClamAV), PDF CDR, and S3 Object Lock WORM in production (`file-validator.ts`, `evidence.service.ts`).
