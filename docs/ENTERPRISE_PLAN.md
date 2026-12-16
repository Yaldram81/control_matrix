# ControlMatrix — Enterprise Plan
**Internal Controls, Risk Assessment & Continuous Auditing Platform**

| Item | Value |
|---|---|
| Document type | Product & Engineering Master Plan |
| Version | 1.0 (Draft) |
| Date | 2026-12-16 |
| Status | For review |

---

## 1. Executive Summary

ControlMatrix is a multi-tenant, enterprise-grade **Governance, Risk & Compliance (GRC)** platform that unifies three disciplines usually handled in spreadsheets and disconnected tools:

1. **Internal Controls Management** — design, document, own and attest to controls (SOX/ICFR, ISO 27001, SOC 2, NIST, COBIT).
2. **Risk Assessment** — identify, score, treat and monitor enterprise, operational, IT and fraud risks.
3. **Continuous Auditing & Control Monitoring (CA/CCM)** — automatically test controls against live data from ERP, IAM, cloud and ITSM systems, raising exceptions in near real time instead of once a year.

**Core value proposition:** *"Test once, satisfy many"* — a single control mapped to multiple frameworks, tested automatically, with tamper-evident evidence ready for internal and external auditors.

### Business goals
| Goal | Target (18 months post-GA) |
|---|---|
| Reduce manual control testing effort | −60% |
| Reduce audit evidence collection time | −70% |
| Shorten exception-to-detection time | From months → < 24 hours for automated controls |
| External auditor reliance on platform evidence | ≥ 50% of key controls |
| Framework coverage out of the box | 10+ frameworks with cross-mappings |

---

## 2. Scope

### In scope (v1 → v3)
- Risk & Control library, Risk-Control Matrix (RCM), process narratives
- Risk assessments (inherent / residual), heat maps, KRIs
- Control testing workflows (design & operating effectiveness, sampling)
- Continuous Control Monitoring engine with connectors
- Issues, deficiencies & remediation tracking
- Evidence vault with immutability and chain of custody
- Audit planning, engagement management, workpapers
- Attestation/certification campaigns (e.g., SOX 302 sub-certifications)
- Policy management & exception requests
- Dashboards, board/audit-committee reporting
- AI assistance (control drafting, mapping, evidence review, anomaly detection)

### Out of scope (initial)
- Full third-party/vendor risk management (planned as add-on, Phase 4)
- ESG reporting, legal case management, whistleblower hotline (integrations only)
- Being a SIEM/log platform (we consume signals, not store raw logs at scale)

---

## 3. Stakeholders & Personas

| Persona | Primary needs |
|---|---|
| **Chief Audit Executive (CAE)** | Audit universe, risk-based audit plan, audit committee reporting |
| **Internal Auditor** | Workpapers, testing, sampling, findings, reviewer sign-off |
| **CRO / Risk Manager** | Risk register, appetite, KRIs, heat maps, treatment plans |
| **Compliance Officer** | Framework mapping, gap analysis, policy attestation |
| **Control Owner** (business/IT) | See my controls, perform & evidence them, remediate issues |
| **CFO / Controller** | SOX/ICFR status, deficiency aggregation, 302/404 sign-off |
| **CISO / IT GRC** | ITGCs, access reviews, change management, cloud controls |
| **External Auditor** (guest) | Read-only scoped access to evidence and test results |
| **Platform Admin** | Tenant config, SSO, roles, connectors, data retention |

---

## 4. Frameworks & Standards Support

| Category | Frameworks |
|---|---|
| Financial controls | SOX 302/404, COSO 2013 Internal Control, J-SOX, ICFR |
| Enterprise risk | COSO ERM 2017, ISO 31000 |
| Information security | ISO/IEC 27001:2022, SOC 2 (TSC 2017), NIST CSF 2.0, NIST SP 800-53, CIS Controls v8 |
| IT governance | COBIT 2019, ITIL change/incident linkage |
| Privacy | GDPR, CCPA/CPRA, ISO 27701 |
| Industry | PCI DSS 4.0, HIPAA, DORA, NIS2, Basel/BCBS 239 (later) |
| Audit standards | IIA Global Internal Audit Standards (2024), PCAOB AS 2201 alignment |

**Common Control Framework (CCF):** A harmonised internal control set with many-to-many mappings to framework requirements, enabling one test to satisfy multiple obligations.

---

## 5. Functional Modules

### 5.1 Organisation & Process Hierarchy
- Entities, business units, locations, processes → sub-processes → activities
- Significant accounts & assertions (Existence, Completeness, Accuracy, Valuation, Rights & Obligations, Presentation)
- In-scope applications & systems inventory (with ITGC linkage)
- Scoping wizard (materiality thresholds, quantitative/qualitative scoping)

### 5.2 Risk Management
- Risk register with taxonomy (strategic, operational, financial, compliance, IT, fraud)
- Configurable scoring models: 3×3 / 5×5, likelihood × impact, velocity, custom formulas
- Inherent → control effectiveness → residual risk calculation
- Risk appetite & tolerance statements with breach alerts
- Key Risk Indicators (KRIs) with thresholds fed by data connectors
- Risk treatment plans (accept / mitigate / transfer / avoid) with owners and due dates
- Bow-tie analysis, fraud risk assessment templates
- Periodic risk assessment campaigns (self-assessment surveys, RCSA)

### 5.3 Control Library & Risk-Control Matrix (RCM)
- Control attributes: objective, description, type (preventive/detective/corrective), nature (manual / IT-dependent manual / automated), frequency, key vs non-key, owner, performer, reviewer, evidence requirements, related IPE/reports
- Many-to-many: Risks ↔ Controls ↔ Framework requirements ↔ Assertions ↔ Systems
- Versioning with full change history and approval workflow
- Control rationalisation analytics (redundant / overlapping controls)
- Import from Excel RCMs with mapping assistant

### 5.4 Control Testing (Manual & Hybrid)
- Test of Design (ToD) and Test of Operating Effectiveness (ToE)
- Test scripts / procedures templates per control
- Statistical & non-statistical sampling engine (per frequency, AICPA-style sample-size tables, random/systematic/haphazard, reproducible seed)
- Population upload with completeness & accuracy checks (IPE validation)
- Attribute testing grid per sample, exceptions captured inline
- Multi-level review & sign-off (preparer → reviewer → manager), with lock-on-signoff
- Roll-forward testing, interim vs year-end
- Reliance on others (internal audit work used by external auditor)

### 5.5 Continuous Control Monitoring (CCM) & Continuous Auditing — *Differentiator*
- **Rule engine:** declarative control tests (SQL / DSL / Python sandbox) run on schedule or event triggers
- **Pre-built analytics library**, e.g.:
  - Segregation of Duties (SoD) conflicts in ERP roles
  - Terminated users with active access (HRIS vs IAM vs apps)
  - Privileged access changes without approved ticket
  - Duplicate vendor / duplicate payment detection
  - Journal entries: weekend/after-hours, round amounts, manual JEs above threshold, self-approved entries
  - Vendor master changes (bank account) followed by payment
  - Production changes without approved change request
  - Cloud misconfiguration (public buckets, MFA disabled, encryption off)
  - Backup job failures, patch SLA breaches
- **Exception management:** triage queue, false-positive tuning, suppression with justification, auto-escalation
- **Control health score** per control, process, entity — feeds residual risk automatically
- **Continuous Risk Assessment:** KRIs and CCM results update risk scores dynamically
- **Benford's law, outlier & ML anomaly detection** on transactional data
- Full test lineage: rule version, data snapshot hash, run time, results → audit-ready evidence

### 5.6 Issues, Deficiencies & Remediation
- Issue sources: tests, CCM exceptions, audits, self-identified, external audit, regulators
- Deficiency classification: control deficiency → significant deficiency → material weakness (with aggregation analysis)
- Root cause taxonomy, action plans, milestones, owners, due dates
- Remediation validation (retest) before closure
- SLA tracking & overdue escalation; risk acceptance workflow with expiry

### 5.7 Evidence Vault
- Upload, link, or auto-collect evidence (via connectors / screenshots / API pulls)
- **Immutable storage** (WORM / object lock), SHA-256 hashing, timestamping
- Chain of custody log; evidence reuse across frameworks and periods
- Retention policies per tenant/regulation, legal hold
- Malware scanning, file-type allowlist, OCR & full-text search
- Evidence request lists (PBC — Provided By Client) with due dates and reminders

### 5.8 Internal Audit Management
- Audit universe & risk-based annual audit plan
- Engagement lifecycle: planning → fieldwork → reporting → follow-up
- Electronic workpapers with templates, tick-marks, cross-referencing
- Time & budget tracking, resource scheduling, skills matrix
- Audit report builder with management responses
- QAIP (Quality Assurance & Improvement Program) support

### 5.9 Attestation & Certification
- Quarterly SOX 302 sub-certification cascades (bottom-up)
- Control owner self-attestations
- Policy acknowledgement campaigns
- Digital signatures with identity assurance

### 5.10 Policy Management
- Policy lifecycle: draft → review → approve → publish → retire
- Policy ↔ control ↔ requirement mapping
- Exception/waiver requests with compensating controls and expiry

### 5.11 Reporting & Analytics
- Role-based dashboards (CAE, CRO, CFO, control owner)
- Heat maps, control coverage, testing progress, deficiency trends, CCM exception trends
- Audit committee / board pack generator (PDF/PPTX)
- Framework readiness & gap reports
- Self-service BI (semantic layer + export to Power BI / Tableau)
- Scheduled report distribution

### 5.12 AI Assistant (Responsible-AI governed)
- Draft control descriptions & test procedures from narratives
- Auto-suggest framework mappings (with confidence and human approval)
- Evidence review: extract dates, approvers, amounts; flag mismatches vs control attributes
- Summarise findings & draft audit reports
- Natural-language query over GRC data ("show key controls failing in EMEA")
- **Guardrails:** tenant-isolated, no training on customer data, human-in-the-loop, citations to source, AI-generated content labelled, full prompt/response audit log

### 5.13 Workflow & Notifications
- Configurable workflow engine (BPMN-style) for approvals, reviews, escalations
- Calendar-driven task generation by control frequency
- Notifications: email, Microsoft Teams, Slack, in-app; digest options

### 5.14 Administration
- Multi-tenant, multi-entity configuration; custom fields & forms
- RBAC + ABAC (by entity, process, framework, data classification)
- SSO (SAML 2.0 / OIDC), SCIM provisioning, MFA enforcement
- Localisation (i18n), multi-currency, time zones
- Data import/export, bulk operations, API keys management

---

## 6. Solution Architecture

### 6.1 High-level architecture

```mermaid
flowchart TD
    subgraph Clients
        WEB["Web App (SPA)"]
        MOB["Mobile (attest/approve)"]
        EXT["External Auditor Portal"]
        API_C["Customer API clients"]
    end

    subgraph Edge
        WAF["WAF / CDN"]
        GW["API Gateway (authN, rate limit)"]
    end

    subgraph Core["Core Services (Kubernetes)"]
        IAM["Identity & Access Service"]
        ORG["Org & Process Service"]
        RISK["Risk Service"]
        CTRL["Control & RCM Service"]
        TEST["Testing & Sampling Service"]
        ISS["Issues & Remediation Service"]
        AUD["Audit Mgmt Service"]
        POL["Policy & Attestation Service"]
        WF["Workflow Engine"]
        NOTIF["Notification Service"]
        RPT["Reporting Service"]
        AI["AI Assistant Service"]
    end

    subgraph CCM["Continuous Monitoring Plane"]
        CONN["Connector Framework"]
        ING["Ingestion & Normalisation"]
        RULE["Rule / Analytics Engine"]
        EXC["Exception Manager"]
    end

    subgraph Data
        PG[("PostgreSQL (OLTP)")]
        OBJ[("Object Storage - WORM Evidence")]
        LAKE[("Analytics Lake / Warehouse")]
        SRCH[("Search Index")]
        BUS["Event Bus (Kafka)"]
        CACHE[("Redis")]
        AUDITLOG[("Immutable Audit Log")]
    end

    subgraph Sources["Customer Systems"]
        ERP["ERP: SAP, Oracle, NetSuite, D365"]
        IDP["IAM: Entra ID, Okta"]
        HR["HRIS: Workday, SuccessFactors"]
        ITSM["ITSM: ServiceNow, Jira"]
        CLOUD["Cloud: AWS, Azure, GCP"]
        DEV["DevOps: GitHub, GitLab"]
    end

    Clients --> WAF --> GW --> Core
    Core <--> BUS
    Core --> PG
    Core --> CACHE
    Core --> SRCH
    Core --> AUDITLOG
    TEST --> OBJ
    Sources --> CONN --> ING --> LAKE
    ING --> RULE --> EXC --> BUS
    RULE --> OBJ
    RPT --> LAKE
```

### 6.2 Architectural principles
- **Modular monolith first, extract services by need.** Start with well-bounded domain modules (DDD bounded contexts) in one deployable to move fast; extract CCM engine, AI, and reporting as independent services early because they have distinct scaling profiles.
- **Event-driven integration** between domains (outbox pattern → Kafka) for auditability and loose coupling.
- **API-first:** every UI capability available via versioned REST (OpenAPI 3.1) + webhooks; GraphQL read layer optional.
- **Tenant isolation by design:** row-level security + tenant-scoped encryption keys; dedicated-DB option for regulated customers.
- **Immutability for audit artefacts:** append-only audit log, hash-chained records, WORM evidence storage.
- **Deployment flexibility:** SaaS (multi-tenant), single-tenant cloud, and customer-VPC/on-prem (Helm) for banks/government.

### 6.3 Continuous monitoring data flow

```mermaid
sequenceDiagram
    participant S as Source System (e.g. SAP)
    participant C as Connector / Agent
    participant I as Ingestion
    participant L as Data Lake
    participant R as Rule Engine
    participant E as Exception Manager
    participant O as Control Owner
    participant K as Risk Service

    C->>S: Scheduled extract / CDC / API pull
    C->>I: Encrypted payload + manifest hash
    I->>L: Normalised to Common Data Model
    R->>L: Execute control test (versioned rule)
    R->>R: Store result + data snapshot hash as evidence
    R->>E: Exceptions
    E->>O: Assign, notify, SLA timer
    O->>E: Resolve / justify / remediate
    E->>K: Update control health -> residual risk
```

### 6.4 Connector strategy
- **Connector SDK** (standard interface: auth, schema discovery, extract, incremental sync, health)
- Modes: cloud API, JDBC/ODBC, file drop (SFTP), and a **lightweight on-prem agent** (outbound-only TLS) for systems behind firewalls
- **Common Data Model** entities: User, Role, Entitlement, Employee, Vendor, Customer, Invoice, Payment, JournalEntry, ChangeTicket, Deployment, Asset, CloudResource, Config
- Priority connectors (Phase 2): SAP S/4HANA, Oracle EBS/Fusion, Microsoft Entra ID, Okta, Workday, ServiceNow, Jira, AWS, Azure, GitHub

---

## 7. Core Domain Data Model

```mermaid
erDiagram
    TENANT ||--o{ ENTITY : has
    ENTITY ||--o{ PROCESS : owns
    PROCESS ||--o{ RISK : contains
    RISK }o--o{ CONTROL : mitigated_by
    CONTROL }o--o{ REQUIREMENT : satisfies
    FRAMEWORK ||--o{ REQUIREMENT : defines
    CONTROL ||--o{ TEST_PLAN : tested_by
    TEST_PLAN ||--o{ TEST_INSTANCE : executes
    TEST_INSTANCE ||--o{ SAMPLE : includes
    TEST_INSTANCE ||--o{ EVIDENCE : supported_by
    CONTROL ||--o{ MONITOR_RULE : automated_by
    MONITOR_RULE ||--o{ RULE_RUN : produces
    RULE_RUN ||--o{ EXCEPTION : raises
    TEST_INSTANCE ||--o{ ISSUE : raises
    EXCEPTION }o--o| ISSUE : escalates_to
    ISSUE ||--o{ ACTION_PLAN : remediated_by
    RISK ||--o{ KRI : measured_by
    RISK ||--o{ ASSESSMENT : scored_in
    CONTROL }o--o{ SYSTEM : depends_on
    POLICY }o--o{ CONTROL : implemented_by
    USER }o--o{ CONTROL : owns
```

Key data design rules:
- All business entities are **temporal/versioned** (valid_from/valid_to) to reconstruct the RCM "as of" any audit period.
- **Period close / freeze**: once an audit period is signed off, records are locked and hash-sealed.
- Soft-delete only; hard-delete via retention policy jobs with logged approval.

---

## 8. Security, Privacy & Compliance (of the platform itself)

ControlMatrix holds highly sensitive audit data; it must exceed the standards it helps customers meet.

| Area | Approach |
|---|---|
| Identity | SAML/OIDC SSO, SCIM, MFA (phishing-resistant/FIDO2 option), session binding, step-up auth for sign-offs |
| Authorization | RBAC + ABAC, least privilege, field-level security, SoD within the platform itself (preparer ≠ reviewer) |
| Encryption | TLS 1.3 in transit; AES-256 at rest; per-tenant keys via KMS; **BYOK/HYOK** for enterprise tier |
| Audit trail | Every create/read-of-sensitive/update/delete logged, hash-chained, exportable to customer SIEM |
| Data residency | Region pinning (EU, US, UK, Middle East, APAC) |
| AppSec | Secure SDLC, threat modelling (STRIDE) per feature, SAST/DAST/SCA, secrets scanning, SBOM, signed images |
| Infra security | CIS-hardened Kubernetes, network policies, private endpoints, zero-trust admin access, bastion-less (SSM/IAP) |
| Connector security | Credentials in vault, least-privilege read-only service accounts, outbound-only agent, payload signing |
| Rule sandbox | Customer-authored scripts run in isolated, resource-limited, no-network containers (gVisor/Firecracker) |
| Privacy | DPIA, data minimisation, PII masking in CCM datasets, DSAR tooling, GDPR DPA |
| Pen testing | Annual third-party + continuous bug bounty |
| **Platform certifications** | SOC 2 Type II, ISO 27001, ISO 27701, ISO 42001 (AI), CSA STAR; FedRAMP/IRAP later |

---

## 9. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Availability | 99.9% SaaS SLA (99.95% enterprise tier); RPO ≤ 15 min, RTO ≤ 4 h |
| Performance | P95 API < 300 ms; dashboards < 2 s; RCM grid of 50k controls paginated & virtualised |
| CCM throughput | ≥ 100M records/day/tenant ingestion; rule runs on 10M-row datasets < 10 min |
| Scalability | 1,000+ tenants; 50k users per tenant; horizontal autoscaling |
| Data retention | Configurable 1–10+ years; legal hold |
| Accessibility | WCAG 2.2 AA |
| Localisation | EN at launch; FR, DE, ES, AR (RTL), JA by Phase 3 |
| Observability | OpenTelemetry traces/metrics/logs; SLO dashboards; per-tenant health |
| Auditability | 100% of state changes attributable to user/system actor with timestamp |
| Browser support | Latest 2 versions of Chrome, Edge, Firefox, Safari |

---

## 10. Technology Stack (Proposed)

| Layer | Choice | Rationale |
|---|---|---|
| Frontend | React + TypeScript, Next.js, TanStack Query/Table, design system (Radix-based), ECharts | Rich grids, enterprise UX, strong typing |
| Backend core | **Java 21 / Spring Boot** *or* **.NET 8** (decision point), modular monolith | Enterprise maturity, strong typing, ecosystem |
| CCM / Analytics | Python (Polars/pandas, DuckDB), Spark for large tenants | Data-science ecosystem |
| Workflow | Temporal or Camunda 8 | Durable, auditable long-running workflows |
| OLTP DB | PostgreSQL 16 (RLS, temporal tables via extensions) | Reliability, RLS for multi-tenancy |
| Analytics store | Snowflake / BigQuery / ClickHouse or Iceberg on object storage | Separation of OLTP & OLAP |
| Search | OpenSearch | Full-text over controls, evidence OCR |
| Messaging | Apache Kafka (managed) | Event sourcing, CCM pipelines |
| Cache | Redis | Sessions, rate limiting |
| Object storage | S3 / Azure Blob with Object Lock (WORM) | Immutable evidence |
| AI | LLM via private endpoints (Azure OpenAI / Vertex AI / Bedrock), RAG with pgvector | Tenant isolation, model choice |
| Infra | Kubernetes (EKS/AKS/GKE), Terraform, Helm, ArgoCD (GitOps) | Portability for on-prem/VPC |
| Secrets | HashiCorp Vault / cloud KMS | Credential & key management |
| Observability | OpenTelemetry, Prometheus, Grafana, Loki/Tempo | Vendor-neutral |
| CI/CD | GitHub Actions / GitLab CI, Trivy, Semgrep, Snyk, Cosign | Supply-chain security |

---

## 11. Delivery Roadmap

```mermaid
flowchart LR
    P0["Phase 0: Discovery and Foundations - M0 to M3"] --> P1["Phase 1: MVP Controls and Risk - M3 to M9"]
    P1 --> P2["Phase 2: Continuous Monitoring - M9 to M15"]
    P2 --> P3["Phase 3: Audit Mgmt and AI - M15 to M21"]
    P3 --> P4["Phase 4: Scale and Ecosystem - M21 to M30"]
```

### Phase 0 — Discovery & Foundations (Months 0–3)
- Customer discovery: 15–20 interviews (CAEs, SOX PMOs, CISOs), 3–5 design partners signed
- Finalise personas, PRDs, Common Control Framework v1, licensing of framework content (ISO, AICPA, etc.)
- Architecture decision records (ADRs): backend language, workflow engine, tenancy model
- Platform foundations: CI/CD, IaC, environments (dev/test/stage/prod), IAM/SSO, audit log, design system
- Security baseline & threat model; start SOC 2 readiness
- **Exit criteria:** signed design partners, approved architecture, walking skeleton deployed

### Phase 1 — MVP: Controls & Risk (Months 3–9)
- Org/process hierarchy, risk register & scoring, control library, RCM, framework mappings (SOX, COSO, ISO 27001, SOC 2, NIST CSF)
- Manual control testing (ToD/ToE), sampling engine, review/sign-off
- Issues & remediation, evidence vault (WORM), PBC requests
- Dashboards v1, Excel import/export, REST API v1
- **Exit criteria:** design partners run one full SOX quarter or ISO surveillance cycle in the platform; SOC 2 Type I achieved

### Phase 2 — Continuous Monitoring (Months 9–15)
- Connector SDK + on-prem agent; 10 priority connectors
- Rule engine, 50+ pre-built analytics (SoD, access, JE, P2P, change mgmt, cloud)
- Exception management, control health scores, KRIs, dynamic residual risk
- External auditor portal; attestations & 302 cascades
- **Exit criteria:** ≥ 30% of design-partner key controls automated; GA release; SOC 2 Type II period started

### Phase 3 — Audit Management & AI (Months 15–21)
- Audit universe, risk-based planning, engagements, workpapers, time tracking, QAIP
- Policy management & exceptions
- AI assistant (drafting, mapping suggestions, evidence extraction, NL query)
- Board pack generator, BI connectors, additional frameworks (PCI DSS, HIPAA, GDPR, DORA, NIS2)
- **Exit criteria:** ISO 27001 certified; AI features pass Responsible-AI review; 25+ paying customers

### Phase 4 — Scale & Ecosystem (Months 21–30)
- Marketplace for connectors & analytics content (partners, Big-4 content packs)
- Third-party risk management add-on, regulatory change management feed
- Single-tenant / customer-VPC deployment, BYOK/HYOK, FedRAMP Moderate pursuit
- Mobile app, advanced ML anomaly detection, predictive risk
- **Exit criteria:** 100+ customers, 99.95% SLA tier, partner ecosystem live

---

## 12. Team & Organisation

### Phase 1 team (~30 FTE), scaling to ~70 by Phase 4

| Function | Phase 1 | Phase 4 | Notes |
|---|---|---|---|
| Product Management | 3 | 6 | One PM per domain (Controls/Risk, CCM, Audit) |
| GRC Subject-Matter Experts | 2 | 5 | Ex-Big-4 / CIA / CISA; own content & frameworks |
| UX / Design | 2 | 4 | Enterprise UX research |
| Backend Engineers | 8 | 18 | Organised in stream-aligned squads |
| Frontend Engineers | 5 | 10 | |
| Data / CCM Engineers | 3 | 10 | Connectors, rule engine, analytics |
| ML / AI Engineers | 0 | 4 | From Phase 3 |
| QA / SDET | 3 | 6 | Automation-first |
| DevOps / SRE / Platform | 3 | 6 | |
| Security (AppSec / GRC) | 1 | 3 | Includes platform's own SOC 2/ISO program |
| Tech Writers / Enablement | 0 | 2 | |

**Squad structure:** Controls & Risk · Testing & Issues · CCM & Connectors · Audit & Reporting · Platform & Security · AI (Phase 3).

**Governance:** Steering committee (monthly), architecture review board (bi-weekly), security review gate per epic, design-partner advisory council (quarterly).

---

## 13. Engineering Practices

- **Methodology:** Scrum/Kanban hybrid, 2-week sprints, quarterly PI planning
- **Branching:** trunk-based with feature flags (progressive rollout per tenant)
- **Definition of Done:** code reviewed, ≥ 80% unit coverage on domain logic, contract tests, threat model updated, docs, accessibility check, feature flag
- **Testing pyramid:** unit → integration (Testcontainers) → contract (Pact) → E2E (Playwright) → performance (k6) → security (ZAP, Semgrep, dependency scanning)
- **Data correctness tests:** golden datasets for every CCM analytic (known exceptions must be detected; false-positive rate tracked)
- **Environments:** dev → test → staging (prod-like, synthetic data) → prod; ephemeral preview envs per PR
- **Release:** weekly SaaS releases; quarterly LTS release for on-prem; change advisory for breaking API changes (12-month deprecation)
- **SRE:** SLOs with error budgets, on-call rotation, blameless postmortems, chaos testing quarterly, DR drills twice a year

---

## 14. Commercial Model (Indicative)

| Tier | Includes |
|---|---|
| **Essentials** | Risk register, control library, manual testing, issues, evidence, 3 frameworks |
| **Professional** | + Unlimited frameworks, attestations, auditor portal, 10 connectors, 50 analytics |
| **Enterprise** | + Full CCM, audit management, AI assistant, BYOK, SSO/SCIM, 99.95% SLA, sandbox tenant |
| **Add-ons** | Extra connectors, content packs, TPRM, dedicated/VPC deployment, premium support |

Pricing basis: per-entity/module platform fee + named-user bands; free unlimited read-only/control-owner users to drive adoption.

---

## 15. Success Metrics (KPIs)

| Dimension | KPI |
|---|---|
| Adoption | Weekly active control owners; % controls with evidence attached on time |
| Automation | % key controls monitored continuously; # automated tests/month |
| Effectiveness | Mean time to detect (MTTD) & remediate (MTTR) exceptions; overdue issues % |
| Audit efficiency | Hours per control test; PBC turnaround time; external audit fee reduction |
| Quality | CCM false-positive rate < 10%; reviewer rework rate |
| Platform | Uptime, P95 latency, deployment frequency, change failure rate (DORA metrics) |
| Business | ARR, NRR > 115%, logo churn < 8%, time-to-value < 60 days |

---

## 16. Risk Register (for the Project)

| # | Risk | L | I | Mitigation |
|---|---|---|---|---|
| R1 | ERP connector complexity (SAP authorisations, custom tables) delays CCM | H | H | Partner with SAP specialists; start with file/agent-based extract; prioritise top 10 analytics |
| R2 | Framework content licensing (ISO, AICPA) costs/restrictions | M | M | Early legal review; reference IDs + customer-licensed text; partner content packs |
| R3 | External auditors don't accept platform evidence | M | H | Engage Big-4 early; evidence lineage & hashing; publish SOC 1/2 reports on the platform |
| R4 | Scope creep toward "everything GRC" | H | M | Strict phase exit criteria; product council; say-no list |
| R5 | High false-positive rates erode trust in CCM | M | H | Tuning workflows, golden datasets, baseline period before alerting |
| R6 | Security breach of highly sensitive audit data | L | Critical | Defense-in-depth, BYOK, pen tests, bug bounty, platform certifications |
| R7 | AI hallucinations in audit context | M | H | RAG with citations, human approval, confidence thresholds, ISO 42001 controls |
| R8 | Competitive pressure (AuditBoard, Workiva, ServiceNow IRM, Archer, MetricStream, Diligent) | H | M | Differentiate on CCM depth, time-to-value, pricing transparency, modern UX |
| R9 | Talent scarcity (GRC + engineering hybrid) | M | M | Hire SMEs from Big-4, cross-training, advisory board |
| R10 | Multi-tenant performance with large CCM datasets | M | H | Separate compute plane for CCM, per-tenant quotas, dedicated-compute option |

---

## 17. Budget Envelope (Indicative, first 24 months)

| Category | Estimate (USD) |
|---|---|
| People (avg ~45 FTE blended) | \$9.0M – \$12.0M |
| Cloud infrastructure & tooling | \$0.8M – \$1.2M |
| Certifications, audits, pen tests | \$0.4M – \$0.6M |
| Framework content licensing & legal | \$0.2M – \$0.4M |
| Go-to-market (design partners, marketing, events) | \$1.5M – \$2.5M |
| Contingency (15%) | \$1.8M – \$2.5M |
| **Total** | **≈ \$13.7M – \$19.2M** |

> [!NOTE]
> Figures are order-of-magnitude placeholders; they depend heavily on location of the team, build-vs-buy decisions and target market (SaaS-only vs on-prem).

---

## 18. Immediate Next Steps (First 30 Days)

1. Confirm product positioning and target segment (see open decisions below)
2. Recruit 3–5 design partners; schedule discovery interviews
3. Hire/assign: Head of Product, Lead Architect, GRC SME lead
4. Produce ADRs for backend stack, tenancy model, workflow engine
5. Draft Common Control Framework v1 and data model v1
6. Stand up repo, CI/CD, IaC skeleton and walking-skeleton app in `f:\control_matrix`
7. Kick off SOC 2 readiness for the platform itself

---

## 19. Open Decisions Requiring Your Input

> [!IMPORTANT]
> These choices materially change the architecture, roadmap and budget.

1. **Target market:** Mid-market SaaS-first, or large enterprise / regulated (banks, government) needing on-prem & VPC?
2. **Primary wedge:** SOX/ICFR (finance-led) vs IT compliance (SOC 2 / ISO 27001, security-led) vs internal audit management?
3. **Backend stack:** Java/Spring Boot vs .NET vs Node/TypeScript (impacts hiring & on-prem story)?
4. **Cloud preference:** AWS, Azure or GCP as primary?
5. **Is this a commercial product or an internal tool** for a single organisation? (An internal build would drop multi-tenancy, billing and marketplace, cutting scope by ~30–40%.)
6. **Team size & timeline constraints** — is the 30-month horizon realistic for your context?
