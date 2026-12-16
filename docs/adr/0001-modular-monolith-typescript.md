# ADR-0001: TypeScript Modular Monolith (Next.js + NestJS + PostgreSQL)

- **Status:** Accepted
- **Date:** 2026-12-16

## Context
Phase 1 focuses on a commercial multi-tenant GRC platform starting with Controls & Risk (risk register, control library, RCM, framework coverage, audit trail). We need fast iteration, strict type safety across API and UI, and a clean path to split out Continuous Control Monitoring (CCM) workers later.

## Decision
1. **pnpm monorepo** with `@controlmatrix/shared` holding canonical enums, 5×5 scoring logic, RBAC permission definitions and Zod schemas shared by frontend and backend.
2. **NestJS modular monolith** (`apps/api`) structured into bounded-context modules (`auth`, `users`, `risks`, `controls`, `frameworks`, `dashboard`, `audit`, `health`).
3. **Next.js App Router** (`apps/web`) acting as both UI and Backend-for-Frontend (BFF) reverse proxy.
4. **PostgreSQL + Prisma** as the OLTP system of record.

## Consequences
- Single language and shared validation schemas eliminate API drift.
- Domain modules can later be extracted into independent services (especially the Python/Polars CCM analytics plane in Phase 2) without rewriting the core domain model.
