---
name: planorix
description: >-
  Lightweight, cross-platform engineering framework for AI coding agents.
  Use ONLY to bootstrap a new project from scratch (greenfield), adopt
  Planorix into an uninitialized repository (brownfield), or explicitly upgrade
  an existing Planorix setup. If the repository already has a Planorix-initialized
  AGENTS.md, follow the local AGENTS.md directly without reloading this skill.
---

# Planorix Engineering Framework

Planorix gives coding agents structured autonomy without ceremonial bloat: **Contracts First**, **isolated Git worktrees**, **5-tier testing cadence**, **context-budget discipline**, and **cross-platform deterministic guardrails** — isolated cleanly under `.planorix/` in target repositories so existing `docs/` and `scripts/` never collide.

> `<skill-dir>` refers to the directory containing this `SKILL.md`.

---

## 0. State Detection & Idempotency (Zero-Overhead)

Check the `AGENTS.md` already loaded in context (0 extra tool calls when present):

- **Already initialized** (`AGENTS.md` states Planorix is initialized): **do NOT** re-run `bootstrap` or `adopt`, and **never** overwrite `AGENTS.md`, `.planorix/ARCHITECTURE.md`, `.planorix/tasks/README.md`, or `.planorix/scripts/guardrails.mjs`. Follow the repository's `AGENTS.md` directly — unless the user explicitly asks to **`upgrade`** Planorix (run `node <skill-dir>/scripts/init.mjs --target <repo> --upgrade` to refresh managed `.planorix/` files without wiping project customizations).
- **Not initialized + empty/new repo:** run **Mode A (`bootstrap`)**.
- **Not initialized + existing codebase:** run **Mode B (`adopt`)**.

---

## 1. Framework Principles

1. **Divide by Work Boundaries, Not Job Titles:** One integrating agent owns the change end-to-end. Spawn read-only researchers/reviewers on demand, and run parallel workers **only** on strictly disjoint `Directory Ownership`.
2. **Cross-Platform First (Windows, macOS, Linux):** Always invoke `node .planorix/scripts/worktree.mjs`, `node .planorix/scripts/task.mjs`, and `node .planorix/scripts/guardrails.mjs`. Never assume Unix-only tools (`bash`, `sed`, `grep`, `chmod`) in runbooks.
3. **No Static Directory Trees:** Never write ASCII directory trees in `.planorix/ARCHITECTURE.md` or project docs; agents discover file layout on demand.
4. **Language Policy:** Planorix itself is in English. When bootstrapping or adopting a repository, generate project docs in English by default (or in the user's preferred language if requested), while keeping commits in English Conventional Commits.

---

## 2. Mode A — `bootstrap` (Greenfield / Starting from Zero)

1. **Clarify Decisions First:** Confirm stack(s), single-app vs. monorepo, cross-stack contract boundaries, and Day-0 observability needs (structured logs, metrics, healthchecks, local compose).
2. **Scaffold Deterministically:** Run `node <skill-dir>/scripts/init.mjs --target <repo> --name <project-name>` (add `--markdownlint` if the user wants `.markdownlint-cli2.jsonc` configured) to create `AGENTS.md`, `.planorix/` (`ARCHITECTURE.md`, `WORKFLOW.md`, `tasks/README.md`, `scripts/`), and `.gitignore` entries.
3. **Fill Project-Specific Context (AI Judgment):** Populate `.planorix/ARCHITECTURE.md` (stack, Day-0 observability, initial ADRs), create `contracts/` if multi-stack/service, and seed initial tasks via `node .planorix/scripts/task.mjs new ...`.
4. **Wire & Verify Guardrails:** Configure `SCOPES` in `.planorix/scripts/guardrails.mjs` for the chosen stack(s) (plus `markdownlint-cli2` if enabled), then run `node .planorix/scripts/guardrails.mjs --list-scopes`.
5. **Initial Commit:** Commit the foundation on the base branch (`main`/`master`) before creating any worktree with `worktree.mjs create`.

---

## 3. Mode B — `adopt` (Brownfield / Existing Repository)

1. **Non-Invasive Rule:** **Never** move, rename, or refactor existing productive code just to fit Planorix.
2. **Read-Only Discovery Scan:** Inspect language/runtime manifests (`package.json`, `pyproject.toml`, `go.mod`, `build.gradle*`, `Makefile`), existing lint/typecheck/test/build scripts, and CI workflows.
3. **Scaffold Deterministically:** Run `node <skill-dir>/scripts/init.mjs --target <repo> --name <project-name>` (add `--markdownlint` if requested; idempotently appends `## Planorix Workflow` if `AGENTS.md` already exists, preserves any existing markdownlint config, and updates `.gitignore` without touching source files).
4. **Document Current Reality (AI Judgment):** Fill `.planorix/ARCHITECTURE.md` describing the *actual* architecture and separating **Legacy Patterns** from **New Code Standards**.
5. **Wrap Existing Commands:** Configure `.planorix/scripts/guardrails.mjs` to invoke existing lint, typecheck, test, and build commands (adding compact reporter flags where supported; include `markdownlint-cli2` if enabled and remove `SCOPES.contracts` if unused).

---

## 4. Daily Execution

Once initialized, follow the target repository's `AGENTS.md` → `.planorix/WORKFLOW.md` (`Quick` vs. `Task`, worktrees, ownership checks, `guardrails.mjs`, 5 testing tiers, and context-budget rules).
