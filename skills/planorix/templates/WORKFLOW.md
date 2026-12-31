# Planorix Workflow

Operational rules, `Quick` vs. `Task` execution modes, Git worktrees, merge gates, testing cadence, and context budget.

## 1. Execution Mode (`Quick` vs. `Task`)

- **`Quick`** *(small bugfix / 1-module tweak)*: work on the current branch (no `TASK-XXX.md`, no worktree). Run Tier 0 + `node .planorix/scripts/guardrails.mjs --scope <side>`.
- **`Task`** *(feature, new module, refactor, or parallel work)*:
  1. **Contracts First:** Merge any `contracts/` changes to the base branch (`main`/`master`) before spawning parallel tasks.
  2. **Define:** Run `node .planorix/scripts/task.mjs new <slug> --owner <path>`, fill in objective, out-of-scope, and acceptance criteria, and commit the new `TASK-XXX.md` on the base branch before creating the worktree.
  3. **Isolate:** Run `node .planorix/scripts/worktree.mjs create TASK-XXX slug` (`1 Task = 1 Branch = 1 Worktree`).
  4. **Loop:** Edit inside `.worktrees/...` and run **Tier 0** (`2–15s`) after each change.
  5. **Merge Gate:** Run `check-ownership`, `guardrails.mjs --scope <side>`, and **Tier 1** (+ **Tier 2** if sensitive paths in `.planorix/ARCHITECTURE.md` changed). For large/high-risk tasks, run a **read-only** review subagent against acceptance criteria.
  6. **Integrate & Clean Up (Single-Writer):** Only the integrating agent merges to the base branch, runs `node .planorix/scripts/task.mjs done TASK-XXX`, and runs `node .planorix/scripts/worktree.mjs remove TASK-XXX --delete-branch`.

## 2. Non-Negotiable Rules

1. **Immutable Constitution:** Never modify `.planorix/ARCHITECTURE.md` during a routine feature/bugfix task; propose an ADR in a dedicated change instead.
2. **Strict Ownership:** Never edit files outside your assigned task's `Directory Ownership`.
3. **Never Skip Gates:** Never bypass `check-ownership` or `guardrails.mjs` before merging to the base branch.
4. **Conventional Commits:** Use English Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`).

## 3. Standard Commands (Windows, macOS, Linux)

```text
node .planorix/scripts/task.mjs new short-slug --owner <path1,path2>
node .planorix/scripts/task.mjs done TASK-001
node .planorix/scripts/worktree.mjs create TASK-001 short-slug
node .planorix/scripts/worktree.mjs list
node .planorix/scripts/worktree.mjs check-ownership TASK-001 <owned-path-1> [owned-path-2]
node .planorix/scripts/worktree.mjs remove TASK-001 [--delete-branch]
node .planorix/scripts/guardrails.mjs --list-scopes
node .planorix/scripts/guardrails.mjs --scope all
```

> **Windows Note:** Worktree directory names are automatically shortened for `MAX_PATH`; for deeply nested repos, run `git config core.longpaths true`.

## 4. Testing Cadence (5 Tiers)

| Tier | Name | When It Runs | Target Duration | Scope & Tools |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0** | **Fast Dev Loop** | Every code edit in a worktree or `Quick` fix | `2–15s` | Only touched file/module unit tests, typecheck, and scoped lint. |
| **Tier 1** | **Worktree Merge Gate** | Before merging a task branch to base | `20–90s` | Full unit suite of touched side, contract validation, and `guardrails.mjs --scope <side>`. |
| **Tier 2** | **Real Integration & Visual** | Only when sensitive paths in `ARCHITECTURE.md` change | `1–3m` | Real DB/cache integration (e.g., Testcontainers/Docker) or visual diff checks. |
| **Tier 3** | **E2E & Real Device** | End of a Milestone or pre-release | `3–8m` | End-to-end API/UI flows, real-device smoke tests, memory/leak checks. |
| **Tier 4** | **Exploratory, Chaos & Load** | On demand, pre-release, or core protocol/economy changes | `5–15m` | Load/concurrency stress tests, fuzzing/monkey runs, large simulations. |

## 5. Agent Context-Budget Rules

1. **Compact Reporters Always:** Use quiet/dot reporters (`vitest run --reporter=dot`, `pytest -q`, `go test ./...`, `./gradlew ... -q --console=plain`, `node --test`).
2. **Redirect Verbose Logs (Tier 2–4):** Write full output to `tests/reports/<task-or-tier>.log` (gitignored) and print only a **<= 20-line summary** to stdout.
3. **Strict Side Isolation:** Never run unrelated side suites when a worktree only touched one side.
4. **No Unrequested Exploratory Runs:** Do not run Tier 3/4 suites during routine tasks unless explicitly requested or closing a Milestone.
