# P1 Sprint Report — work-line status, evidence and gaps

- Date: 2026-10-15 (**snapshot 17:52–17:57 +08:00**)
- Phase: **P1 — runtime & core foundation** (active; [`p1-plan.md`](../architecture/p1-plan.md))
- Branch: `docs/p1-handoff` — this report is a **read-only audit** of sibling worktrees; it ran no
  installation, no checkout and no test inside any of them.
- Prepared by: Agent 12. Superseded history: [`P0-bootstrap-report.md`](P0-bootstrap-report.md) (frozen).
- Decisions extracted from this sprint: [`ADR-0003`](../decisions/ADR-0003-p1-core-and-export-boundaries.md).
- Next actions: [`NEXT-TASKS.md`](../agents/NEXT-TASKS.md).

> **Read this first — what "verified" means in this report.**
> This document is an audit, not a delivery. The columns below distinguish three different things:
> **E1 = executed evidence** (an artifact a worktree actually produced), **E2 = static evidence** (code was
> read and its contents are quoted), **E3 = unverified** (the file exists, but the command that would prove
> it was **not** run — by design, because running `install`/`test`/`build` inside another agent's worktree
> would modify it, which this task forbids). No claim in this report is based on inference from intent.

## 1. Repository state during the sprint

| Fact                          | Observed                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main` at 17:52               | `c2247cb` *"Merge pull request #12 from Jimqiu1003/chore/p1-project-transition"*                                                                     |
| `main` at 17:54               | `049cc2d` *"Merge pull request #13 from Jimqiu1003/docs/p1-command-protocol"* — **`main` advanced mid-audit**                                        |
| Consequence                   | `docs/architecture/command-protocol.md` (34,836 B) is now in `main`; the `docs/p1-command-protocol` worktree and branch were removed after the merge |
| Registered worktrees at 17:54 | 8 (main + 7 task worktrees). `docs-p1-command-protocol` had disappeared between 17:52 and 17:53                                                   |
| PR-only rule                  | Held: the only `main` movement in this window was a merge commit from PR #13, not a direct push                                                     |

The worktrees were **actively being written** while this audit ran: between 17:52 and 17:54 the desktop
worktree deleted two files and added three, the core worktree committed, and the exporters worktree created
four files. Every row below carries the SHA observed at the time of reading.

## 2. Work-line status

| #   | Branch                            | SHA @ read    | Committed?                          | Working tree @ read                                                                                                                                                                |
| --- | --------------------------------- | ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `feat/p1-core-commands`           | `a8bf609`     | **yes** — 1 commit, 7 files, +1209  | 1 untracked file: `packages/core/src/qa.audit.test.ts`                                                                                                                              |
| 2   | `feat/p1-desktop-runtime`         | `c2247cb`     | no                                  | 7 modified (`package.json`, `main.ts`, `index.html`, `main.tsx`, `styles.css`, `tsconfig.json`, `vite.config.ts`, `pnpm-lock.yaml`) + 5 untracked paths                        |
| 3   | `feat/exporters`                  | `c2247cb`     | no                                  | 2 modified (`packages/exporters/package.json`, `src/index.ts`) + 6 untracked sources                                                                                                |
| 4   | `feat/p1-core-document-commands`  | `c2247cb`     | no                                  | 3 untracked: `packages/core/src/{command.ts,document.ts,ids.ts}` — a **competing core implementation**                                                                              |
| 5   | `feat/html-bridge-sanitize`       | `c2247cb`     | no                                  | 2 modified `package.json` files only; **`node_modules` absent** → work effectively not started                                                                                      |
| 6   | `chore/ci-hardening`              | `c2247cb`     | **no commits**                      | clean                                                                                                                                                                              |
| 7   | `docs/p0-independent-audit`       | `c2247cb`     | **no commits**                      | clean                                                                                                                                                                              |

Only work-line 1 has a commit. **Six of seven worktrees hold uncommitted work**, which violates
`COLLABORATION.md` §3.9 ("unfinished work leaves a recoverable record … never an unexplained dirty tree")
for work-lines 2–4 in particular.

## 3. Work-line 1 — core document model and reversible commands

- **Branch + SHA:** `feat/p1-core-commands` @ `a8bf609` — *"feat(core): add structured document model,
  reversible commands and undo/redo"*.
- **Files changed (committed):** `packages/core/README.md`, `packages/core/src/document.ts`,
  `packages/core/src/commands.ts`, `packages/core/src/id.ts`, `packages/core/src/index.ts`,
  `packages/core/src/document.test.ts`, `packages/core/src/commands.test.ts` — 7 files, **+1209** vs `c2247cb`.
- **Uncommitted:** `packages/core/src/qa.audit.test.ts` (13,481 B).

**Static evidence (E2).** `Presentation {id, title, slides}` → `Slide {id, name, elements}` →
`Element = text | rect | ellipse`, all `z.strictObject`, discriminated union on `kind`; factories parse
through their own schema; `parsePresentation`/`parseElement` return `Result<_, DocumentError>` with codes
`invalid-document`, `invalid-element`, `slide-not-found`, `element-not-found`, `nothing-to-undo`,
`nothing-to-redo`. `Command {label, run, invert(before)}` with `DocumentHistory` (redo stack cleared on
`execute`, failed command leaves document and stacks untouched, `undo`/`redo` return errors instead of
throwing, un-derivable inverses degrade to a labelled `noopCommand`).

**Test inventory (E3 — counted by grep of `it(`/`test(`, NOT executed):**

| File                                  | `it(`/`test(` occurrences |
| ------------------------------------- | ------------------------- |
| `packages/core/src/document.test.ts`  | 11                        |
| `packages/core/src/commands.test.ts`  | 9                         |
| `packages/core/src/result.test.ts`    | 5                         |
| `packages/core/src/qa.audit.test.ts`  | 25                        |

**Not verified — and how to verify:**

```powershell
pnpm --filter @auralide/core test        # vitest run
pnpm --filter @auralide/core typecheck
pnpm --filter @auralide/core lint
pnpm --filter @auralide/core build
```

Not run here because `feat-p1-core-commands` has `node_modules` present and a `test` script
(`"test": "vitest run"`), so the command would have executed — but it writes Turborepo/cache state into
another agent's worktree, which this task forbids. **"Implemented" is therefore `active`, not `done`.**

**Gap against the plan.** `p1-plan.md` §Acceptance and ADR-0002 §3 both promise an element set of *"text,
shape, **image reference**"*. The delivered `ELEMENT_KINDS` is `['text', 'rect', 'ellipse']` — there is no
image kind and no image reference field. This is a real, un-met acceptance criterion, not a stylistic one.

### 3.1 An independent QA audit of this line already exists (untracked)

`packages/core/src/qa.audit.test.ts` (13,481 B, 25 cases, authored by the QA agent, **uncommitted**) is not a
duplicate of the author's tests — it probes the model adversarially and names four defects. Its `it` titles,
read verbatim (E2; the tests themselves were **not executed**, E3):

| Named finding                                                                                     | Contract it breaks                                                    |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `BUG-1 addSlide reports a malformed slide as invalid-element instead of a document-level code`     | `DocumentErrorCode` semantics                                         |
| `BUG-2 updateElement lets a runtime patch rewrite the element id`                                  | ADR-0003 §1 identity stability / core README claim                    |
| `BUG-3 undoing a slide removal re-appends the slide at the end instead of its original index`      | exact-round-trip undo (ADR-0003 §2)                                   |
| `factories throw on invalid input while operations return Result (README: "none throws")`          | README claim; factories use `.parse`, operations return `Result`      |

Two further case titles record accepted-but-noteworthy behaviour rather than bugs:
`createSlide shares the *element objects* with the caller (mutation leak candidate)` and
`parsePresentation accepts duplicate slide ids (missing document-level id uniqueness check)`. A final case,
`core sources import nothing from another @auralide package`, supports the ADR-0001 layer rule.

**Why this matters for the handoff:** the third and fourth findings contradict claims made in
`packages/core/README.md` and in ADR-0003 §1–§2. Whoever merges `a8bf609` must reconcile them; the QA file
must not be silently dropped, because it is currently the only adversarial evidence for this line.

## 4. Work-line 2 — desktop runtime (uncommitted, but with executed evidence)

- **Branch + SHA:** `feat/p1-desktop-runtime` @ `c2247cb` (no commit; `M pnpm-lock.yaml` with **+3** lines).
- **Files present at 17:56:** `src/main/main.ts` (7,184 B), `src/main/preload.ts` (1,152 B),
  `src/shared/{api.ts,channels.ts,schemas.ts}`, `src/renderer/{index.html,main.tsx,styles.css}`,
  `test/smoke.electron.mjs` (8,718 B), `scripts/launch.mjs` (1,669 B),
  `vite.preload.config.ts`, `tsconfig.build.json`.
- **Removed during the audit window:** `src/preload/preload.cts`, `src/main/ipc.ts`, `src/shared/csp.ts`.

**Executed evidence (E1) — the one genuinely proven result in this sprint:**
`apps/desktop/test-artifacts/production.json` (untracked; `test-artifacts/` is not committed) records a
production-mode Electron launch:

```
mode: production        durationMs: 541
startupLines: [auralide] startup loadPath=production electron=44.7.2
              chrome=152.0.7977.149 node=24.21.0
              preload=…/apps/desktop/dist/main/preload.cjs  renderer=…/dist/renderer/index.html
checks: 20 total → 19 pass, 1 FAIL
```

Passing negative checks (these are the P1.1 security assertions): `window.require` → `undefined`,
`window.process` → `undefined`, `window.module` → `undefined`, `window.ipcRenderer` → `undefined`,
`bridge keys` → exactly `bridgeVersion,getRuntimeInfo,ping`, `bridge is frozen` → true,
`allow-listed ping` → `ok: hello from the renderer`, `invalid ping refused` → `refused: invalid-payload`,
`unexpected field refused` → false with code `invalid-payload`, `csp violations in console` → 0,
`page errors` → `""`, `production csp is strict` → true.

**The failing check (E1, honest):** `"development csp allows the vite preamble"` → `pass: false`,
`actual: false`, `expected: true`. The dev CSP path is broken/unaudited **after** `src/shared/csp.ts` was
deleted in the consolidation, so the two-policy design of ADR-0002 §1 currently holds only on the production
side.

**Second, smaller inconsistency (E1):** the same artifact reports its own top-level `electronVersion` as
`"unknown"` while the startup line in the same file contains `electron=44.7.2`. The evidence file's summary
field is less accurate than its raw log.

**Static evidence (E2).** `main.ts` contains `contextIsolation: true`, `nodeIntegration: false`,
`sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, plus `will-navigate` and
`setWindowOpenHandler` handlers, and an allow-list gate that throws for any channel outside
`IPC_ALLOW_LIST`. `package.json` adds a `zod` dependency and a
`"smoke": "node test/smoke.electron.mjs all"` script; `build` now also runs
`vite build --config vite.preload.config.ts`.

**Verify with:**

```powershell
pnpm --filter @auralide/desktop build
pnpm --filter @auralide/desktop smoke   # writes test-artifacts/production.json
```

`pnpm --filter @auralide/desktop dev` (Vite dev server + `AURALIDE_DEV_SERVER_URL`) is the path the failing
check covers, and it was **not** verified here (E3).

## 5. Work-line 3 — exporters (uncommitted)

- **Branch + SHA:** `feat/exporters` @ `c2247cb`; `M packages/exporters/package.json` (adds
  `"test": "vitest run"`), `M packages/exporters/src/index.ts`; untracked `types.ts`, `html.ts`, `markdown.ts`,
  `plaintext.ts`, `normalize.ts`, `exporters.test.ts` (12 `it(` cases by grep — E3, not executed).
- **Static evidence (E2):** `ExportFormat = 'markdown' | 'html' | 'plaintext'`; `DocumentLike`/`SlideLike`/
  `ElementLike` are all-optional duck types; the package deliberately does not import `@auralide/core`,
  while `package.json` still declares `"@auralide/core": "workspace:*"` (declared-but-unused — see ADR-0003
  §3). `SlideLike.title` does not match core's `Slide.name`, so a core→`DocumentLike` adapter is required and
  has not been written.
- **Not verified (E3):** whether `vitest` is declared as a devDependency of `packages/exporters` in this
  worktree (the file was not read), and whether the tests pass:
  `pnpm --filter @auralide/exporters test`.

## 6. Work-line 4 — the second core implementation (a conflict, not a workstream)

`feat-p1-core-document-commands` @ `c2247cb` carries three untracked modules — `src/command.ts`,
`src/document.ts`, `src/ids.ts` — that implement the **same P1.2 deliverable with a different id design**
(branded `pres_`/`slide_`/`el_` ids) than the committed `feat-p1-core-commands` version. Both worktrees
write the same logical files under `packages/core/src/`. Under `COLLABORATION.md` §3.4 two writers must not
modify the same file concurrently, and under `TASK-PROTOCOL.md` §3.3 two `active` tasks must not share a
`scope.writes` entry. **This is the single largest integration risk in P1**: whichever line is merged
second will conflict textually, and they already disagree semantically about id semantics.

No file was read in depth on that line beyond its existence, its names and its `ids.ts` design (observed in
the `feat-p1-core-commands` copy at 17:52 before it was dropped there).

## 7. Work-lines 5–7

| Branch                      | Status                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `feat/html-bridge-sanitize` | `M packages/canvas/package.json`, `M packages/html-bridge/package.json`, **no `node_modules`** → cannot build or test yet.  |
| `chore/ci-hardening`        | Clean at `c2247cb`, **zero commits ahead of `main`** → nothing delivered; confirm whether it is still wanted.               |
| `docs/p0-independent-audit` | Clean at `c2247cb`, **zero commits ahead of `main`** → nothing delivered; confirm whether it is still wanted.               |

## 8. Summary: verified vs unverified

| Claim                                                                  | Status                                                                 |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Production Electron launch reaches `runtime-status=ready`              | **Verified** — `test-artifacts/production.json`, 19/20 checks          |
| Renderer receives no `require`/`process`/`module`/`ipcRenderer`        | **Verified** — same artifact, negative checks                          |
| Bridge is frozen with exactly `bridgeVersion,getRuntimeInfo,ping`      | **Verified** — same artifact                                            |
| Invalid and over-specified IPC payloads are refused in the main process| **Verified** — same artifact, code `invalid-payload`                    |
| Production CSP is strict, with 0 console CSP violations                | **Verified** — same artifact                                            |
| Development CSP allows the Vite preamble                               | **FAILS** — same artifact, `pass: false`                                |
| Core model + commands are implemented and reviewed statically          | Verified as *code exists* (`a8bf609`); **tests not executed** (E3)      |
| Core suites pass (11 + 9 + 5 + 25 catalogued cases)                    | **未验证** — `pnpm --filter @auralide/core test` not run (see §3)        |
| Exporters render Markdown/HTML/plain text correctly                    | **未验证** — `pnpm --filter @auralide/exporters test` not run            |
| `@auralide/core` is callable headlessly, and desktop↔core is wired     | **未验证** — no artifact; `apps/desktop` declares the dependency only    |
| The six P1.2 operations exist under one dispatcher with revisions      | **Partially**: six reversible commands exist; the revision counter / `expectedRevision` conflict path was **not found** in `feat-p1-core-commands` (see NEXT-TASKS task 5) |
| CI green on any P1 branch                                              | **未验证** — not checked in this audit                                   |

## 9. Known gaps (ordered by integration risk)

1. **Two parallel `core` implementations** (work-lines 1 vs 4) — same paths, different id semantics.
2. **Six of seven worktrees are dirty**; only `a8bf609` is committed, so most P1 work exists only on this machine.
3. **Dev CSP check fails** and `src/shared/csp.ts` (the single source of the two policies) was deleted.
4. **No revision counter, no `expectedRevision` path and no edit-origin recording in the delivered core.**
   A grep for `revision|expectedRevision|origin|schemaVersion|SCHEMA_VERSION` across every committed core
   source (`document.ts`, `commands.ts`, `id.ts`, `index.ts`, `layer.ts`, `result.ts`, and the two committed
   test files) matches **only the English word "original"** in three comments — no identifier of the contract
   exists. ADR-0002 §3–§4 and `p1-plan.md` §P1.2 require an explicit `SCHEMA_VERSION`, per-command
   `expectedRevision` stale-edit refusal and origin (human/agent/import) recording. The delivered
   `DocumentHistory` is a linear undo/redo stack over one immutable document with no document revision at
   all. **Verified absent by grep**, not merely "not found by reading".
5. **Image element kind missing** from the model that the plan promises.
6. `qa.audit.test.ts` (25 cases) sits untracked inside `packages/core/src/` while
   `docs/agents/COLLABORATION.md` §2 assigns QA output to `tests/fixtures/**` / `docs/qa/**`.
7. Exporters' declared-but-unused `@auralide/core` dependency and the `Slide.name`/`SlideLike.title` mismatch.
8. Two worktrees have zero commits; one has no `node_modules`.
