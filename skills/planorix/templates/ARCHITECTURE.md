# Architecture & Technical Constitution — `<PROJECT_NAME>`

> Read-only during routine tasks; changes require an ADR.

---

## 1. Overview

- **Purpose:** `<Short description of what the system does>`
- **Architecture Style:** `<e.g., Modular Monolith / Monorepo / CLI / Microservice>`
- **Primary Boundaries:** `<e.g., client/ <-> server/ via contracts/openapi.yaml>`

## 2. Stack & Runtime

| Layer | Technology / Standard | Notes |
| :--- | :--- | :--- |
| **Language / Runtime** | `<e.g., Node.js 24 LTS / Python 3.12 / Go 1.23 / Kotlin>` | `<Version pins>` |
| **Framework** | `<e.g., NestJS / FastAPI / Jetpack Compose>` | `<Key conventions>` |
| **Persistence / Cache** | `<e.g., PostgreSQL 17, Redis 7>` | `<ACID / migration strategy>` |
| **Contracts (SSOT)** | `<e.g., OpenAPI 3.1, JSON Schema, SQL DDL>` | `<Location in contracts/>` |
| **Testing & Lint** | `<e.g., Vitest, ESLint, Ruff, JUnit5>` | `See .planorix/WORKFLOW.md` |

- **Tier 2+ Triggers *(Optional)*:** `<Sensitive paths requiring Tier 2+ integration/visual checks, e.g., migrations/, shared UI>`

## 3. Legacy vs. New Code Boundaries *(Optional — Brownfield Projects)*

- **Legacy Areas:** `<Paths that follow older conventions; do not refactor opportunistically>`
- **New Code Standard:** `<Rules that apply strictly to new modules and touched files>`

## 4. Day-0 Observability

- **Structured Logs:** `<JSON logger, PII redaction rules, correlation/trace IDs>`
- **Metrics & Healthchecks:** `<Health endpoint, key business/limit counters>`
- **Local Stack:** `<e.g., docker compose -f infra/docker-compose.yml up -d>`

## 5. Architectural Decision Records (ADRs)

| ID | Date | Decision | Rationale / Impact |
| :--- | :--- | :--- | :--- |
| `ADR-001` | `<YYYY-MM-DD>` | `<Initial architecture baseline>` | `<Why this choice was made>` |
