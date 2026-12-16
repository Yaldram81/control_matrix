# ControlMatrix

Enterprise **Internal Controls, Risk Assessment & Continuous Auditing (GRC)** platform.

- Master plan: [docs/ENTERPRISE_PLAN.md](docs/ENTERPRISE_PLAN.md)
- Architecture decisions: [docs/adr/](docs/adr/)
- Security verification plan: [docs/SECURITY_VERIFICATION.md](docs/SECURITY_VERIFICATION.md)

## Repository layout

```text
apps/
  api/        NestJS modular monolith (Phases 1-4: auth, tenancy/RLS, audit log, org/processes,
              risks, controls, RCM CSV, testing/sampling, issues, evidence vault, CCM/connectors,
              KRIs, SOX 302 attestations, internal audit, policies/waivers, TPRM, regchange,
              external auditor portal, responsible-AI assistant)
  web/        Next.js 15 App Router UI (24 routes) + BFF proxy (/api/* -> API)
packages/
  shared/     Shared TypeScript domain enums, 5x5 & vendor scoring, AICPA sampling, RBAC, Zod schemas
infra/
  db/         PostgreSQL least-privilege bootstrap (migrator vs app role)
  docker-compose.yml
docs/         Enterprise plan, ADRs, security verification checklist
```

## Prerequisites

- **Node.js** 22+ (tested on 24.x)
- **pnpm** 10+
- **PostgreSQL** 16+ (either local service or Docker via `infra/docker-compose.yml`)

## Quick start (local development)

### 1. Install dependencies
```powershell
pnpm install
```

### 2. Provision PostgreSQL
**Option A — Docker:**
```powershell
Copy-Item infra\.env.example infra\.env
# Edit infra\.env with strong random passwords
docker compose --env-file infra\.env -f infra\docker-compose.yml up -d
```

**Option B — Local PostgreSQL:**
Run [infra/db/bootstrap.sql](infra/db/bootstrap.sql) as the `postgres` superuser, passing strong passwords via `-v`:
```powershell
psql -U postgres -v migrator_password="<STRONG_PW_1>" -v app_password="<STRONG_PW_2>" -f infra\db\bootstrap.sql
```

### 3. Configure environment & run migrations + seed
```powershell
Copy-Item apps\api\.env.example apps\api\.env
# Fill in DATABASE_URL (controlmatrix_app) and MIGRATION_DATABASE_URL (controlmatrix_migrator)
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

### 4. Start API & Web App (single command)
```powershell
pnpm dev       # starts API (http://127.0.0.1:4000/api) + Web UI (http://127.0.0.1:3000)
```
For production builds (`pnpm build`), run `pnpm start`.

Visit `http://127.0.0.1:3000/register` to create your first tenant and admin account.

## Scripts

| Command | Description |
|---|---|
| `pnpm build` | Build shared package, Prisma client, API and web app |
| `pnpm typecheck` | Run TypeScript typechecks across all workspaces |
| `pnpm test` | Run unit tests (domain scoring/schemas, CSRF, password hashing, audit hash chain) |
| `pnpm db:migrate` | Apply Prisma migrations using the privileged migrator role |
| `pnpm db:seed` | Seed global frameworks (COSO, ISO 27001, SOC 2, NIST CSF, SOX ITGC) |
| `pnpm db:seed:demo` | Seed an opt-in local demo tenant (`Acme Global Financial`) with sample RCM, tests & issues |

## Security highlights

- **Server-side opaque sessions** (`HttpOnly`, `SameSite=Strict`, `__Host-` in HTTPS), never stored in `localStorage`.
- **BFF proxy** in Next.js forwards `/api/*` so cookies stay first-party.
- **Double-submit CSRF** protection enforced on all mutating routes (including login/register).
- **Argon2id** password hashing + `zxcvbn` strength enforcement (12+ chars).
- **Least-privilege DB roles**: runtime API uses `controlmatrix_app` (DML only; `UPDATE`/`DELETE` revoked on `audit_events`); migrations use `controlmatrix_migrator`.
- **Tamper-evident audit trail**: per-tenant SHA-256 hash chain with built-in verification endpoint (`/api/audit-events/verify`).
- **Strict CSP with per-request nonces** (`middleware.ts`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
