<div align="center">

# ControlMatrix

**Enterprise Governance, Risk, Internal Controls & Continuous Auditing (GRC) Platform**

*Test once. Monitor continuously. Prove assurance in real time.*

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-15_App_Router-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-11_Modular_Monolith-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B_with_RLS-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM_6-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Security](https://img.shields.io/badge/Security-Zero--Trust_%2B_SHA--256_Chain-059669?style=flat-square)](#security--zero-trust-architecture)

</div>

---

## Overview

**ControlMatrix** is a multi-tenant, enterprise-grade GRC platform that unifies **Internal Controls Management**, **Enterprise Risk Assessment**, **Continuous Control Monitoring (CCM)**, **Internal Audit Management**, **Third-Party Risk (TPRM)**, and **Responsible-AI Assistance** into a single, cryptographically auditable system of record.

Built around a **Common Control Framework (CCF)** (*"test once, satisfy many"*), ControlMatrix replaces disconnected spreadsheets with tamper-evident SHA-256 evidence, automated ERP/IAM/Cloud control analytics, Segregation-of-Duties (SoD) sign-offs, and PostgreSQL Row-Level Security (RLS) tenant isolation.

### Table of Contents
- [Platform Capabilities](#platform-capabilities)
- [System Architecture](#system-architecture)
- [Security & Zero-Trust Architecture](#security--zero-trust-architecture)
- [Compliance Frameworks Included](#compliance-frameworks-included)
- [Repository Layout](#repository-layout)
- [Quick Start](#quick-start)
- [API Surface Overview](#api-surface-overview)
- [Workspace Scripts & Verification](#workspace-scripts--verification)
- [Documentation & ADRs](#documentation--adrs)

---

## Platform Capabilities

### Phase 1 — Core Controls, Risk & Assurance
- **Executive GRC Command Center**: Real-time assurance hero gauges (Automation %, Test Pass Rate, CCM Health, Avg Framework Readiness), 8 drill-down KPI cards, interactive **5×5 Inherent & Residual Risk Matrices**, SVG Risk Severity Donut, Executive Triage Queue, and 9-framework readiness cards.
- **Organisation & Process Hierarchy**: Legal entities, business units, geographic regions, and SOX/ICFR materiality-scoped business processes linked to risks and controls.
- **Enterprise Risk Register**: 5×5 likelihood × impact inherent and residual scoring, risk reduction calculation, appetite/treatment tracking, soft-delete archival, and multi-facet filtering.
- **Control Library & Risk-Control Matrix (RCM)**: Many-to-many Risks ↔ Controls ↔ Framework Requirements mapping, key-control tagging, **RFC 4180 CSV Export & Bulk Import** with OWASP formula-injection neutralization.
- **Control Testing & AICPA Sampling**: Test of Design (`ToD`) and Test of Operating Effectiveness (`ToE`) workpapers, AICPA baseline sample-size recommendations by control frequency, reproducible seeded sampling (`RANDOM`, `SYSTEMATIC`, `HAPHAZARD`, `JUDGMENTAL`), inline sample grading, **Segregation of Duties (SoD)** sign-off enforcement, and permanent lock-on-approval.
- **Issues, Deficiencies & Remediation**: ICFR classification (`Observation`, `Control Deficiency`, `Significant Deficiency`, `Material Weakness`), SLA overdue detection, Action Plan milestones, and milestone-gated closure.
- **Tamper-Evident Evidence Vault & PBC**: Magic-byte verified uploads (`PDF`, `PNG`, `JPEG`, `CSV`, `TXT`, max 10 MB), UUID storage outside web root, SHA-256 sealing & download integrity checks, and Provided-By-Client (PBC) request workflows.

### Phase 2 — Continuous Control Monitoring, KRIs & Attestations
- **Data Connectors & Common Data Model**: Connectors for `ERP_SAP`, `IAM_ENTRA`, `HRIS_WORKDAY`, `ITSM_SERVICENOW`, `CLOUD_AWS`, `DEVOPS_GITHUB`, and `CSV_FEED`, ingesting normalized, SHA-256 hash-sealed snapshots.
- **Deterministic CCM Analytics Engine** (6 built-in audit analytics):
  1. `SOD_CONFLICT` — Toxic ERP/financial role combinations per user
  2. `TERMINATED_ACTIVE_ACCESS` — Cross-dataset join of HRIS terminations vs active IAM/ERP accounts
  3. `JOURNAL_ENTRY_ANOMALY` — Weekend postings, round manual amounts above threshold, and self-approved entries
  4. `DUPLICATE_PAYMENT` — Matching vendor + amount within lookback window or duplicate invoice reference
  5. `UNAPPROVED_PROD_CHANGE` — Production deployments missing CAB approval or self-deployed by author
  6. `CLOUD_MISCONFIGURATION` — Public storage buckets, disabled encryption at rest, or missing MFA
- **Exception Triage & Escalation**: Deduplicated exception queues, mandatory justification for `FALSE_POSITIVE` / `SUPPRESSED` dispositions, SHA-256 run lineage, and **one-click escalation to formal Remediation Issues**.
- **Key Risk Indicators (KRIs)**: Dynamic `GREEN` / `AMBER` / `RED` threshold monitoring with optional automatic CCM rule feeds and audit-logged appetite breach alerts.
- **SOX 302 Attestations & Sub-Certifications**: Bottom-up executive and control-owner certification campaigns sealed with per-signer SHA-256 digital signature digests.

### Phase 3 — Internal Audit, Policies & Responsible-AI Copilot
- **Internal Audit Management**: Risk-based annual audit plan, engagement lifecycle, budget vs rolled-up actual hours, electronic workpapers with SoD reviewer lock, 5-attribute IIA audit findings with one-click promotion to remediation Issues, and **Audit Committee Board Pack (`.md`) generation**.
- **Policy Management & Exception Waivers**: Versioned policy lifecycle (`DRAFT` → `PUBLISHED` → `RETIRED`), Policy ↔ Control links, and time-bounded exception waivers with compensating controls and SoD approval.
- **Responsible-AI GRC Copilot (ISO/IEC 42001 Governed)**: Strictly tenant-isolated natural-language GRC query with source citations, AI-labelled Control & Test Procedure drafter (1-click Save as Draft), and Framework Auto-Mapping suggester with confidence scores — every prompt/response audited in `ai_interaction_logs` and `audit_events`.

### Phase 4 — Third-Party Risk, Regulatory Horizon & External Auditor Portal
- **Third-Party / Vendor Risk Management (TPRM)**: Criticality tiering (`Tier 1–4`), data-classification tracking, SOC 2 / ISO 27001 assurance badges, and 5-domain due-diligence maturity scoring.
- **Regulatory Change Management Horizon**: Curated global regulatory feed (EU DORA, PCI DSS 4.0.1, PCAOB AS 2201, EU AI Act, NIST CSF 2.0) with deduplicated sync, framework linkage, and applicability triage.
- **External Auditor Reliance Portal**: Dedicated read-only `EXTERNAL_AUDITOR` role gated by time-bounded, revocable `ExternalAuditorGrant` records. Exposes only signed-off control tests, SHA-256-sealed evidence, published policies, CCM run lineage, and live hash-chain verification. Revoking a grant immediately terminates all active sessions for that auditor.

### Enterprise UX
- Categorized collapsible navigation rail (6 GRC domains, 19 views) with custom SVG vector icons
- Global **`Ctrl+K` / `⌘K` Command Palette** for instant workspace navigation and executive exports
- Full **Light & Dark Mode** token system, right-hand **Slide-Over Drawers**, shimmer skeleton loaders, segmented tabs, and toast notifications

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Browser Client (Light / Dark Enterprise UI)"]
        UI["Next.js 15 App Router (24 routes)\nCommand Palette · Heat Maps · Drawers"]
    end

    subgraph Edge["Web BFF & Security Middleware"]
        MW["middleware.ts\nPer-Request Nonce CSP · X-Frame-Options: DENY · no-store"]
        BFF["Next.js BFF Proxy (/api/* -> 127.0.0.1:4000)\nFirst-Party HttpOnly Session Cookies"]
    end

    subgraph API["NestJS 11 Modular Monolith (apps/api)"]
        GUARDS["Global Fail-Closed Guard Pipeline\nThrottler -> Double-Submit CSRF -> SessionAuth -> RBAC Permissions"]
        CORE["Core GRC: Org · Risks · Controls · RCM CSV · Testing · Issues · Evidence"]
        ASSURE["Assurance: CCM Analytics · Connectors · KRIs · Attestations · Audit · Policies"]
        ECO["Ecosystem: Vendors (TPRM) · RegChange · Auditor Portal · AI Copilot"]
        AUDIT["Hash-Chained AuditService (pg_advisory_xact_lock + SHA-256)"]
    end

    subgraph Data["Persistence & Immutable Storage"]
        PG[("PostgreSQL 16/18\n24 Tables with Row-Level Security (RLS)\ncontrolmatrix_app (DML) vs controlmatrix_migrator (DDL)")]
        VAULT[("Evidence Vault (Outside Web Root)\nUUID Storage Keys · Magic-Byte Verified · SHA-256 Sealed")]
    end

    UI --> MW --> BFF --> GUARDS
    GUARDS --> CORE & ASSURE & ECO
    CORE & ASSURE & ECO --> AUDIT
    CORE & ASSURE & ECO & AUDIT --> PG
    CORE --> VAULT
```

---

## Security & Zero-Trust Architecture

ControlMatrix is engineered to exceed the compliance standards it helps customers verify. See [docs/SECURITY_VERIFICATION.md](docs/SECURITY_VERIFICATION.md) for the full checklist and pre-production backlog.

| Control Domain | Implementation |
|---|---|
| **Authentication & Sessions** | Opaque 256-bit CSPRNG server-side sessions stored as SHA-256 hashes; `HttpOnly`, `SameSite=Strict`, `__Host-` prefix over HTTPS; idle (30m) & absolute (8h) expiry; immediate revocation on logout, role change, deactivation, or external grant revocation. |
| **Password Security** | Argon2id (`19 MiB`, `t=2`, `p=1`, unique per-user salts) + `zxcvbn` contextual strength enforcement (12–128 chars) + timing equalisation on unknown accounts. |
| **CSRF & HTTP Hardening** | Double-submit cookie CSRF guard (`crypto.timingSafeEqual`) on all `POST`/`PATCH`/`DELETE` routes (including login/register), strict per-request nonce CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, strict CORS & HTTP method allow-lists, rate limiting. |
| **Multi-Tenancy & PostgreSQL RLS** | Explicit `tenantId` scoping on every query backed by **PostgreSQL Row-Level Security** policies across **24 tenant tables** (`0008_tenant_rls`) and `PrismaService.withTenantRls()`. |
| **Least-Privilege DB Roles** | `controlmatrix_migrator` owns schema DDL; runtime `controlmatrix_app` is DML-only with `UPDATE`, `DELETE`, and `TRUNCATE` explicitly revoked on `audit_events` (`0002_audit_append_only`). |
| **Tamper-Evident Audit Chain** | Every state change commits atomically with a per-tenant SHA-256 hash-chained `AuditEvent` (`canonicalJson` + `prevHash`), verifiable anytime via `GET /api/audit-events/verify`. |
| **Segregation of Duties (SoD)** | Server-enforced SoD blocks preparers from approving their own control tests or audit workpapers, and requesters from approving their own policy waivers. Approved tests and workpapers are permanently locked. |
| **Evidence & CSV Hardening** | Magic-byte binary inspection (`PDF`, `PNG`, `JPEG`, `CSV`, `TXT`), 10 MB cap, strict directory-boundary path validation, SHA-256 verification on download (`Content-Disposition: attachment`), and OWASP CSV formula-injection neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`). |
| **PII Masking** | Email addresses are masked in UI directory/profile labels (`e***a@company.com`) and zero secrets or user objects are printed to client/server logs. |

---

## Compliance Frameworks Included

Seeded via `pnpm db:seed` (9 standards, 71 baseline requirements ready for cross-mapping):

| Code | Standard / Framework | Version | Seeded Requirements |
|---|---|---|---:|
| `COSO-2013` | COSO Internal Control — Integrated Framework | 2013 | 17 |
| `ISO27001-2022` | ISO/IEC 27001 Annex A | 2022 | 13 |
| `SOC2-TSC` | SOC 2 Trust Services Criteria | 2017 (rev. 2022) | 10 |
| `NIST-CSF-2.0` | NIST Cybersecurity Framework | 2.0 | 10 |
| `PCI-DSS-4.0` | Payment Card Industry Data Security Standard | 4.0.1 | 5 |
| `GDPR` | EU General Data Protection Regulation | 2016/679 | 5 |
| `SOX-ITGC` | SOX IT General Controls (Common Domains) | 2024 | 4 |
| `DORA` | EU Digital Operational Resilience Act | 2022/2554 | 4 |
| `HIPAA` | HIPAA Security Rule Safeguards | 45 CFR Part 164 | 3 |

---

## Repository Layout

```text
control_matrix/
├── apps/
│   ├── api/                        # NestJS 11 modular monolith (port 4000, loopback)
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # 28 models across Phases 1–4
│   │   │   ├── migrations/         # 8 SQL migrations (0001_init -> 0008_tenant_rls)
│   │   │   ├── seed.js             # Idempotent 9-framework catalogue seed
│   │   │   └── seed-demo.js        # Opt-in enterprise demo workspace seeder
│   │   ├── scripts/with-migrator.mjs
│   │   └── src/                    # 21 modules (auth, ccm, tests, issues, evidence, ai, portal, ...)
│   └── web/                        # Next.js 15 App Router UI + BFF proxy (port 3000)
│       ├── middleware.ts           # Per-request CSP nonce & session gate
│       └── src/
│           ├── app/                # 19 GRC workspace views + split-screen auth + design system CSS
│           ├── components/         # AppShell, CommandPalette, HeatMap, Modal/Drawer, Icons, UI gauges
│           └── lib/                # Typed BFF API client (auto-CSRF), AuthContext, ThemeContext
├── packages/
│   └── shared/                     # Shared enums, 5x5 & vendor scoring, AICPA sampling, RBAC, Zod schemas
├── infra/
│   ├── db/bootstrap.sql            # Least-privilege PostgreSQL role & DB bootstrap
│   └── docker-compose.yml          # Optional containerized Postgres (127.0.0.1:5433)
├── scripts/
│   └── run-all.mjs                 # Single-command runner for API + Web (zero shell invocation)
└── docs/
    ├── ENTERPRISE_PLAN.md          # 19-section product & engineering master plan
    ├── SECURITY_VERIFICATION.md    # Security controls verification & TODO(security) tracker
    └── adr/                        # Architecture Decision Records (0001–0003)
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22` (tested on `24.x`)
- **pnpm** `>= 10`
- **PostgreSQL** `>= 16` (local service or Docker)

### 1. Install dependencies
```powershell
pnpm install
```

### 2. Bootstrap PostgreSQL
**Option A — Local PostgreSQL:**
```powershell
psql -h 127.0.0.1 -p 5432 -U postgres `
  -v migrator_password="<STRONG_RANDOM_PW_1>" `
  -v app_password="<STRONG_RANDOM_PW_2>" `
  -f infra\db\bootstrap.sql
```

**Option B — Docker Compose (binds to `127.0.0.1:5433`):**
```powershell
Copy-Item infra\.env.example infra\.env
# Populate strong passwords in infra\.env
docker compose --env-file infra\.env -f infra\docker-compose.yml up -d
```

### 3. Configure environment, migrate & seed frameworks
```powershell
Copy-Item apps\api\.env.example apps\api\.env
# Set DATABASE_URL (controlmatrix_app) and MIGRATION_DATABASE_URL (controlmatrix_migrator)
pnpm db:migrate
pnpm db:seed
```

### 4. (Optional) Seed the Enterprise Demo Workspace
Populates **Acme Global Financial** with 2 legal entities, 4 SOX processes, 6 risks, 6 controls, 3 CCM connectors & rules, 2 KRIs, control tests, issues, an active SOX 302 campaign, an internal audit engagement, policies & waivers, TPRM vendors, regulatory updates, and an external auditor reliance grant. Refuses to run when `NODE_ENV=production` and prints a freshly generated random password once:
```powershell
pnpm db:seed:demo
```

### 5. Launch the entire platform with one command
```powershell
pnpm dev        # Hot-reload development: Web UI (http://127.0.0.1:3000) + API (http://127.0.0.1:4000/api)
```
Or build and run in production mode:
```powershell
pnpm build
pnpm start
```

Open **`http://127.0.0.1:3000/login`** (or **`/register`** to provision a fresh tenant workspace). Press **`Ctrl+K`** anywhere inside the app to open the Command Palette.

---

## API Surface Overview

All endpoints are served under `/api` (proxied same-origin by the Next.js BFF) and enforce global rate limiting, double-submit CSRF on writes, session authentication, and RBAC permissions:

| Module | Base Path | Key Capabilities |
|---|---|---|
| **Auth & Users** | `/api/auth`, `/api/users` | CSRF issuance, tenant registration, login/logout, session profile, RBAC user management |
| **Org & Scope** | `/api/org` | Legal entities and SOX-scoped business processes |
| **Risks & Controls** | `/api/risks`, `/api/controls` | 5×5 scoring, CRUD, soft-archival, Risk ↔ Control ↔ Requirement RCM mappings |
| **RCM CSV** | `/api/rcm` | Formula-safe CSV export (`rcm`, `risks`, `controls`, `audit`) & validated bulk CSV import |
| **Testing** | `/api/tests` | ToD/ToE workpapers, AICPA seeded sampling, sample grading, submit, SoD approve/lock |
| **Issues** | `/api/issues` | Deficiency tracking, action plan milestones, milestone-gated closure |
| **Evidence & PBC** | `/api/evidence`, `/api/pbc` | Magic-byte verified upload, SHA-256 integrity download, PBC request lifecycle |
| **CCM & KRIs** | `/api/ccm` | Connectors, SHA-256 snapshot ingest/sync, 6 analytics, exception triage/escalation, KRIs |
| **Attestations** | `/api/attestations` | SOX 302 / Control Owner campaigns, SHA-256 signed responses |
| **Internal Audit** | `/api/engagements` | Engagements, SoD workpapers, findings, promote-to-issue, Markdown Board Pack |
| **Policies** | `/api/policies` | Versioned policy lifecycle, control links, SoD exception waivers |
| **TPRM & RegChange** | `/api/vendors`, `/api/regchange` | Vendor tiering, 5-domain due diligence, curated regulatory horizon sync & triage |
| **Auditor Portal** | `/api/portal` | RLS-backed read-only reliance package, scoped grant issuance & immediate revocation |
| **AI Copilot** | `/api/ai` | Tenant-isolated NL query with citations, control drafter, framework mapping suggester |
| **Audit & Health** | `/api/audit-events`, `/api/health` | Paginated ledger, full SHA-256 hash-chain verification, liveness/readiness probes |

---

## Workspace Scripts & Verification

| Command | Description |
|---|---|
| `pnpm dev` | Start API + Web App together in watch mode (single command) |
| `pnpm start` | Start compiled production API + Web App together |
| `pnpm build` | Build `@controlmatrix/shared`, Prisma Client, NestJS API, and Next.js Web App |
| `pnpm typecheck` | Run strict TypeScript checks across all 3 workspaces |
| `pnpm test` | Run all **57 unit tests** across 8 Jest suites (scoring, AICPA sampling, RBAC, audit hash chain, CSRF, Argon2id/zxcvbn, evidence magic-byte validator, CSV formula injection, CCM analytics, AI matcher) |
| `pnpm db:migrate` | Deploy Prisma migrations using `controlmatrix_migrator` |
| `pnpm db:seed` | Seed all 9 compliance frameworks |
| `pnpm db:seed:demo` | Seed opt-in local demo tenant (`Acme Global Financial`) |

---

## Documentation & ADRs

- **[Enterprise Product & Engineering Master Plan](docs/ENTERPRISE_PLAN.md)** — Vision, personas, frameworks, architecture, data model, 4-phase roadmap, KPIs, and risk register.
- **[Security Verification Plan](docs/SECURITY_VERIFICATION.md)** — Implemented controls and tracked `TODO(security)` pre-production hardening items.
- **[ADR-0001: TypeScript Modular Monolith](docs/adr/0001-modular-monolith-typescript.md)**
- **[ADR-0002: Server-Side Sessions, BFF Proxy & Double-Submit CSRF](docs/adr/0002-session-auth-bff-csrf.md)**
- **[ADR-0003: Multi-Tenancy Isolation & Tamper-Evident Audit Trail](docs/adr/0003-multi-tenancy-and-audit-trail.md)**
