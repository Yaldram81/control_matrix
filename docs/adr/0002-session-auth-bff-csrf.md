# ADR-0002: Server-Side Sessions, BFF Proxy & Double-Submit CSRF

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
ControlMatrix stores sensitive risk, control and audit data. Browser-accessible JWTs in `localStorage` are vulnerable to XSS exfiltration and cannot be revoked immediately upon user deactivation or role change.

## Decision
1. **Opaque server-side sessions**: 256-bit CSPRNG tokens hashed with SHA-256 before storage in `sessions`. Cookies use `HttpOnly`, `SameSite=Strict`, `Path=/`, no `Domain`, and the `__Host-` prefix whenever `COOKIE_SECURE=true` (mandatory in production).
2. **Immediate revocation**: Logout, role changes, and account deactivation delete active session rows immediately. Both idle (30 min default) and absolute (8 hr default) expiry are enforced server-side.
3. **BFF pattern**: `apps/web` proxies `/api/*` server-side to `apps/api`, keeping session cookies first-party and avoiding exposing the API directly.
4. **CSRF defence-in-depth**: `CsrfGuard` requires a matching double-submit cookie and `X-CSRF-Token` header (constant-time comparison) on all mutating HTTP methods, including `/auth/login` and `/auth/register`.

## Follow-ups
- Add SSO (SAML 2.0 / OIDC), SCIM provisioning, and MFA (TOTP / WebAuthn) in Phase 2.
- Back rate limiting (`@nestjs/throttler`) with Redis before scaling past a single API replica.
