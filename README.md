# Planorix

**Planorix** (companion to [Astrix](https://github.com/prentece/astrix)) is a lightweight, cross-platform, agent-agnostic engineering framework for AI coding agents. It sits cleanly between unstructured *vibe coding* and heavy, ceremonial spec-driven harnesses.

## Installation

Install directly from GitHub as an Agent Skill (compatible with Antigravity, Claude Code, Codex, Cursor, Gemini CLI, and any agent supporting the Agent Skills standard):

```bash
npx skills add prentece/planorix
```

## Core Pillars

1. **Contracts First:** Shared schemas, APIs, SQL, and design tokens (`contracts/`) land on the base branch before parallel implementation begins.
2. **Work Boundaries & Git Worktrees:** `1 Task = 1 Branch = 1 Worktree` with explicit **Directory Ownership**, ownership checks, and a **Single-Writer** rule for shared control files.
3. **5-Tier Testing Cadence & Context Budget:** Fast local feedback on every edit, strict merge gates, and path-triggered heavier suites — using compact reporters and keeping verbose logs out of agent stdout.
4. **Deterministic Guardrails & Scaffolding:** Zero-dependency Node.js ESM scripts (`init.mjs`, `task.mjs`, `worktree.mjs`, and `guardrails.mjs`) isolated under `.planorix/` in target repos, working identically on **Windows, macOS, and Linux**.
5. **Immutable Project Constitution & Day-0 Observability:** `.planorix/ARCHITECTURE.md` stays read-only during routine feature/bugfix tasks; architectural shifts require explicit approval and an ADR entry.

## Quick Start

### Starting from Zero (Greenfield — `bootstrap`)

Ask your coding agent:
> *"Initialize this project with Planorix"*

The agent clarifies stack, boundaries, and Day-0 observability, scaffolds `AGENTS.md`, `.planorix/` (`ARCHITECTURE.md`, `WORKFLOW.md`, `tasks/`, `scripts/`), and `contracts/` (if multi-stack), and creates the initial task backlog.

### Existing Repository (Brownfield — `adopt`)

Ask your coding agent:
> *"Adopt Planorix in this existing repository"*

The agent performs a read-only discovery scan, documents current reality and *Legacy vs. New Code* boundaries in `.planorix/ARCHITECTURE.md`, and wraps your existing lint/typecheck/test/build commands inside `.planorix/scripts/guardrails.mjs` without colliding with existing `docs/` or `scripts/`.

## Daily Workflow: `Quick` vs. `Task`

| Mode | When to Use | Isolation | Verification |
| :--- | :--- | :--- | :--- |
| **`Quick`** | Small bugfix or localized tweak in 1 module | Current branch (no worktree, no `TASK-XXX.md`) | Tier 0 + `node .planorix/scripts/guardrails.mjs --scope <side>` |
| **`Task`** | Feature, new module, refactor, or parallel work | `.worktrees/task-xxx-slug` + `TASK-XXX-slug.md` | Tier 0 in loop → Tier 1 (+ Tier 2 if triggered) + ownership check |

## Running Tests & Checks

```bash
npm run lint:md
npm test
npm run check
```
