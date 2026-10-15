# NEXT-TASKS — executable handoff for the next Agent/Codex session

Prepared by Agent 12 at **2026-10-15 17:52–18:05 +08:00**, from a read-only audit of the sibling worktrees.
Sources: [`P1-sprint-report.md`](../reports/P1-sprint-report.md) (state and evidence),
[`ADR-0003`](../decisions/ADR-0003-p1-core-and-export-boundaries.md) (decisions taken in code).
Protocol to follow: [`TASK-PROTOCOL.md`](TASK-PROTOCOL.md), [`COLLABORATION.md`](COLLABORATION.md),
[`WORKTREE-GUIDE.md`](WORKTREE-GUIDE.md).

**Base state when you start.** `main` is `049cc2d` (PR #13 merged; `docs/architecture/command-protocol.md`
is in `main`). The six P1 task branches are still at `c2247cb` and are **behind `main`** — each owner
rebases/merges its own branch before opening a PR. The worktree root is
`D:\01_Projects\01_MyProjects\Auralide Worktrees\`.

**Do not trust any "done" in this list.** Every acceptance command below was catalogued but **not executed**
by Agent 12: running `install`/`test`/`build` inside another agent's worktree would have modified it, which
that audit was forbidden to do. You are expected to run them. A task is `done` only when its command's
observed output is pasted into the task record (`TASK-PROTOCOL.md` §4).

Ordered by integration risk, not by size. Tasks 1–3 are blocking; 4–10 are independent.

---

## Task 1 — Resolve the duplicated `core` implementation (BLOCKING)

- **Why:** `feat/p1-core-commands` @ `a8bf609` committed the P1.2 deliverable, and
  `feat/p1-core-document-commands` @ `c2247cb` simultaneously holds an **untracked** second implementation of
  the same paths (`packages/core/src/{command.ts,document.ts,ids.ts}`, branded `pres_`/`slide_`/`el_` ids).
  Two writers touched the same logical files; `COLLABORATION.md` §3.4 and `TASK-PROTOCOL.md` §3.3 forbid this.
- **Files:** `packages/core/src/{command.ts,document.ts,ids.ts}` (worktree `feat-p1-core-document-commands`);
  `packages/core/src/{document.ts,commands.ts,id.ts,index.ts}` (worktree `feat-p1-core-commands`).
- **Do:** have the Lead decide, in writing, which id scheme survives (`id.ts` prefix scheme vs branded
  `ids.ts`) — ADR-0003 §1 records the choice of `id.ts` but explicitly leaves this open. Then delete or
  commit the losing line. Do not merge both.
- **Acceptance:** `git -C "<losing worktree>" status --porcelain` prints **nothing**, and
  `git -C "D:\01_Projects\01_MyProjects\Auralide Dev" worktree list` no longer shows a core worktree with a
  different id scheme. If the losing line is kept deliberately, its ADR/task record states why.
- **Depends on:** Lead decision. **Risk:** the two lines disagree semantically about id semantics, so a
  textual merge is not enough — a semantic decision is required (`COLLABORATION.md` §6, "semantic conflict").

## Task 2 — Land or relocate the untracked QA audit

- **Why:** `packages/core/src/qa.audit.test.ts` (13,481 B, 25 cases) is the only adversarial evidence for
  `core` and is **uncommitted**. Its `it` titles name four defects (BUG-1…BUG-3 plus "factories throw while
  README says none throws"). Losing it loses the evidence.
- **Files:** `packages/core/src/qa.audit.test.ts` (untracked in `feat-p1-core-commands`).
- **Do:** commit it, and decide its home — `COLLABORATION.md` §2 assigns QA output to `tests/fixtures/**` and
  `docs/qa/**`, not into `packages/core/src/`.
- **Acceptance:** `pnpm --filter @auralide/core test` output pasted into the task record, showing the
  catalogued case count and the pass/fail of the four named findings.
- **Depends on:** Task 1 (so the audit runs against the surviving implementation). **Risk:** if it is run
  before Task 1, it audits the wrong line.

## Task 3 — Implement the missing revision / origin contract (ADR-0002 §3–§4)

- **Why:** a grep over **all committed core sources** for `revision|expectedRevision|origin|schemaVersion|
  SCHEMA_VERSION` matches only the English word "original" in comments. The contract that ADR-0002 §3–§4 and
  `p1-plan.md` §P1.2 require — explicit `SCHEMA_VERSION`, per-command `expectedRevision` refusal of stale
  edits, and origin (`human`/`agent`/`import`) recording — is **absent**. The delivered `DocumentHistory` is a
  linear undo/redo stack with no document revision.
- **Files:** `packages/core/src/document.ts` (add `revision` + `SCHEMA_VERSION`), `commands.ts` (carry
  `expectedRevision`, record origin, refuse stale edits), `index.ts` (exports), plus tests.
- **Acceptance:** `pnpm --filter @auralide/core test` passes with a case that applies a command carrying a
  stale `expectedRevision` and observes a typed refusal **and** an unchanged document, plus a
  parse/serialize round-trip asserting `SCHEMA_VERSION`.
- **Depends on:** Task 1. **Risk:** this changes the document schema after other worktrees (exporters,
  desktop) already assume a shape — land it before Task 7's adapter, not after.

## Task 4 — Fix the three named core defects and the README contradiction

- **Why:** the QA titles are specific: BUG-1 (malformed slide reported as `invalid-element`), BUG-2 (a runtime
  patch can rewrite an element `id` — the exclusion in `ElementPatch` is type-level only), BUG-3 (undo of a
  slide removal re-appends at the end instead of re-inserting at the original index). `packages/core/README.md`
  separately claims "none throws" while the factories use `schema.parse` and do throw.
- **Files:** `packages/core/src/document.ts` (`addSlide` error code, `updateElement` id guard, slide
  re-insertion order), `packages/core/src/commands.ts` (`removeSlideCommand.invert` index), `README.md`.
- **Acceptance:** `pnpm --filter @auralide/core test` green with the four audit cases passing, or the task
  record states for each one why the current behaviour is intended (`TASK-PROTOCOL.md` §1: acceptance
  criteria may not be weakened after the fact without the Lead's agreement).
- **Depends on:** Tasks 1, 2. **Risk:** BUG-3 may be a real ordering bug in the model rather than the command;
  read `removeSlide` before patching the inverse.

## Task 5 — Add the image element kind that the plan promises

- **Why:** `p1-plan.md` and ADR-0002 §3 require elements "text, shape, **image reference**"; the delivered
  `ELEMENT_KINDS` is `['text', 'rect', 'ellipse']` with no image kind.
- **Files:** `packages/core/src/document.ts` (new schema member + factory), `index.ts`, tests;
  then `packages/exporters/src/types.ts` if the exporter must render it.
- **Acceptance:** `pnpm --filter @auralide/core test` with a case proving an image element survives
  `parsePresentation(JSON.parse(JSON.stringify(doc)))` losslessly, and is rejected when the reference is empty.
- **Depends on:** Task 3 (schema shape). **Risk:** decide the reference form (path vs asset id) before
  writing — the storage layer (not in P1) will own resolution.

## Task 6 — Fix the failing dev-CSP smoke check and restore one CSP source

- **Why:** executed evidence `apps/desktop/test-artifacts/production.json` reports 19/20 checks passing; the
  single failure is `"development csp allows the vite preamble"` (`actual: false`, `expected: true`).
  `src/shared/csp.ts` — the file that was the single source for both policies — was deleted during the
  consolidation, so ADR-0002 §1 currently holds on the production side only.
- **Files:** `apps/desktop/src/main/main.ts`, `apps/desktop/src/renderer/index.html`,
  `apps/desktop/vite.config.ts`, `apps/desktop/test/smoke.electron.mjs`; re-introduce one shared CSP module.
- **Acceptance:** `pnpm --filter @auralide/desktop build` then `pnpm --filter @auralide/desktop smoke` →
  `test-artifacts/production.json` with **20/20** `pass: true`, and the production policy still asserted as
  strict (never relax prod to make dev pass).
- **Depends on:** nothing. **Risk:** the tempting fix is to widen the production policy — that is the exact
  regression ADR-0002 §1 forbids.

## Task 7 — Commit the exporters, then wire them

- **Why:** `feat/exporters` @ `c2247cb` has 6 untracked sources and 2 modified files, and materialises
  ADR-0003 §3: the package declares `"@auralide/core": "workspace:*"` while deliberately importing nothing
  from it, and `SlideLike.title` disagrees with core's `Slide.name`, so a core→`DocumentLike` adapter is
  required and does not exist.
- **Files:** `packages/exporters/src/{types,index,html,markdown,normalize,plaintext,exporters.test.ts}.ts`,
  `packages/exporters/package.json`, plus the new adapter (location is the Lead's call — outside the package
  per its own doc comment).
- **Acceptance:** `pnpm --filter @auralide/exporters test` output pasted in; and either the `@auralide/core`
  dependency is actually used by the adapter or it is removed from `package.json`. Both files must agree.
- **Depends on:** Task 3 for a frozen schema. **Risk:** `vitest` may not be declared as a devDependency of
  `packages/exporters` (not checked by the audit) — verify before trusting a "no tests found" result.

## Task 8 — Unblock or drop `feat/html-bridge-sanitize`

- **Why:** that worktree has only two modified `package.json` files and **no `node_modules`**, so nothing
  there can build or test.
- **Files:** `packages/canvas/package.json`, `packages/html-bridge/package.json`.
- **Acceptance:** either `pnpm install` in that worktree followed by `pnpm verify` (or the task's narrower
  gate) with output pasted, or the branch is recorded as `dropped` with a reason
  (`TASK-PROTOCOL.md` §2).
- **Depends on:** `WORKTREE-GUIDE.md` §Notes — each worktree needs its own `pnpm install`.
- **Risk:** it edits dependency manifests, i.e. integrator-owned files; a feature branch requests that change,
  it does not decide it.

## Task 9 — Decide the fate of the two zero-commit worktrees

- **Why:** `chore/ci-hardening` and `docs/p0-independent-audit` are clean at `c2247cb` with **zero commits**
  ahead of `main`. They are unexplained branches.
- **Acceptance:** each is either started (task record + first commit) or removed via
  `pnpm worktree -- remove -Name <name>`; `pnpm worktree -- list` shows no branch with zero commits and no
  task record.
- **Risk:** `remove` refuses unmerged work — that refusal is intentional; do not force it.

## Task 10 — Lead: merge order and single-writer config (integration)

- **Why:** only `feat/p1-core-commands` has a commit. Six worktrees hold uncommitted work, and
  `COLLABORATION.md` §3.9 requires a recoverable record instead of a dirty tree.
- **Files owned by the integrator only:** `package.json`, `pnpm-lock.yaml`, `turbo.json`, `tsconfig.base.json`,
  `eslint.config.js`, `.github/**`, `docs/decisions/**`.
- **Do:** have `feat/p1-desktop-runtime` (`package.json` adds `zod`; `pnpm-lock.yaml` +3 lines) land **after**
  the branches that add no dependencies, or serialize it explicitly; resolve lockfile conflicts by re-running
  `pnpm install`, never by hand.
- **Acceptance:** `pnpm verify` green on the integrated `main` after each merge, and
  `git -C "D:\01_Projects\01_MyProjects\Auralide Dev" log --oneline -1` shows a merge commit (never a direct
  push).
- **Risk:** `gh pr merge --delete-branch` breaks Windows long-path cleanup on this repository
  (`WORKTREE-GUIDE.md` §5) — merge **without** `--delete-branch`, fast-forward `main`, then
  `pnpm worktree -- remove -Name <name>`.

---

## Not verified by this audit — do not inherit as fact

| Item                                                            | How to check                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------- |
| Core suites (11 + 9 + 5 + 25 catalogued cases) pass              | `pnpm --filter @auralide/core test`                                 |
| Exporters suites (12 catalogued cases) pass                     | `pnpm --filter @auralide/exporters test`                            |
| `@auralide/core` is callable headlessly                         | `node -e "import('@auralide/core')"` after `build`                  |
| Desktop↔core boundary is wired (no layer skipping)              | read `apps/desktop` imports, then `pnpm --filter @auralide/desktop build` |
| CI is green on any P1 branch                                    | check the PR's required `verify` check                              |
| Development mode starts against the Vite dev server             | `pnpm --filter @auralide/desktop dev` (the failing smoke check covers it) |
