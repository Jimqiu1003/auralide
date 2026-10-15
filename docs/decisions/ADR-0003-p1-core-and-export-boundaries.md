# ADR-0003 — P1: stable ids, reversible commands, the export boundary and the single IPC bridge

- Status: **Proposed** (awaiting Lead acceptance — `docs/decisions/**` is integrator-owned)
- Date: 2026-10-15
- Deciders: Project Owner (Jim), Lead Engineering Agent (to confirm)
- Extends: [`ADR-0002`](ADR-0002-p1-runtime-and-core.md) (P1 runtime shell, IPC baseline, model and command contract)
- Related: [`p1-plan.md`](../architecture/p1-plan.md), [`command-protocol.md`](../architecture/command-protocol.md),
  [`COLLABORATION.md`](../agents/COLLABORATION.md)
- Prepared by: **Agent 12** (docs/p1-handoff). Every decision below is derived from code that exists in a
  sibling worktree, not from intent. Evidence was read at **2026-10-15 17:52–17:57 +08:00**; the worktrees
  were changing during that window, so each claim carries its source SHA or path.

## Context

ADR-0002 fixed the contract for P1 on paper. Between 17:52 and 17:57 the implementations landed in parallel
worktrees, and four questions that ADR-0002 left open were answered **in code** — in two cases by two
different answers in two different worktrees. This ADR records what actually happened, so the next session
inherits facts instead of re-deriving them.

Observed baseline at the start of this review: `main` was `c2247cb`; by 17:54 `main` had advanced to
`049cc2d` (*"Merge pull request #13 from Jimqiu1003/docs/p1-command-protocol"*), i.e. the command-protocol
document was merged and its worktree removed while this review was running.

## Decision

### 1. One stable-id scheme: `createIdFactory` in `packages/core/src/id.ts`

- An id is assigned **once**, is opaque, URL-safe, and prefixed by node kind: `prs_…`, `sld_…`, `txt_…`,
  `rect_…`/`ellipse_…`.
- The suffix is `Date.now().toString(36)` + a process-local base36 sequence + 8 random characters, read from
  `crypto.getRandomValues` when available and from `Math.random()` otherwise (`id.ts`, `readRandomBytes`).
- The clock is injectable (`createIdFactory(clock)`), so tests and replaying imports get deterministic ids.
- **`id` and `kind` are excluded from an update patch**: `ElementPatch` is
  `Partial<Omit<TextElement, 'id' | 'kind'>> | Partial<Omit<ShapeElement, 'id' | 'kind'>>`. Identity is fixed
  for a node's whole life, which is what lets commands, undo/redo and future persistence address nodes by id.

> **Caveat, verified after this decision was written.** The exclusion is **type-level only**. The untracked
> QA audit in the same worktree (`packages/core/src/qa.audit.test.ts`) contains
> `it('BUG-2 updateElement lets a runtime patch rewrite the element id')`, i.e. an object carrying `id` can
> still pass at runtime because nothing re-narrows it before `elementSchema.parse`. The invariant this
> decision relies on is therefore **not enforced**; see `NEXT-TASKS.md` task 6.

Evidence: `packages/core/src/id.ts`, `packages/core/src/document.ts` (`createId('prs' | 'sld' | 'txt' | kind)`),
commit `a8bf609` in `feat/p1-core-commands` (*"feat(core): add structured document model, reversible commands
and undo/redo"*, 7 files, +1209 vs `c2247cb`), and `packages/core/README.md`.

**Alternative considered and not adopted (yet).** A second module, `packages/core/src/ids.ts`, defines
Zod-**branded** ids with different prefixes (`pres_`, `slide_`, `el_`) and a typed `IdGenerator`
(`presentationId` / `slideId` / `elementId`). It was present in `feat-p1-core-commands` at 17:52, is **not**
part of `a8bf609`, and still exists as an untracked file (together with `command.ts` and a second
`document.ts`) in `feat-p1-core-document-commands`. Branded ids buy compile-time protection against passing a
slide id where an element id is expected; they cost branded types across the whole model. The delivered core
uses the untyped-but-prefixed scheme; the branded variant is **unresolved duplicate work**, not a decision —
see `NEXT-TASKS.md` task 1.

### 2. Undo is a **reversible command**, not a snapshot or a diff log

```ts
interface Command {
  readonly label: string;
  readonly run: (doc: Presentation) => Result<Presentation, DocumentError>;
  readonly invert: (before: Presentation) => Command;
}
```

- `invert` derives the opposite command **from the document the command is about to change**, which is what
  makes round trips exact: undoing `removeElement` re-inserts the element **at its original index**
  (`removeElementCommand` → `insertElementCommand(slideId, element, index)`), and undoing `updateElement`
  restores the previous field values via `elementPatchOf(previous)`.
- `DocumentHistory.execute` applies the command, pushes `{label, command, inverse}` onto the undo stack and
  **clears the redo stack** (the usual editor contract).
- A command that fails validation leaves the document **and both stacks** untouched.
- `undo`/`redo` on an empty stack return a typed `DocumentError` (`nothing-to-undo` / `nothing-to-redo`)
  instead of throwing; if an inverse can no longer be derived, the history degrades to an explicit
  `noopCommand` labelled with the reason (`no element <id> to restore`) rather than corrupting state.
- Nothing is mutated in place: `execute` swaps the history's immutable document value.

Evidence: `packages/core/src/commands.ts`, `packages/core/src/commands.test.ts` (9 `it(` cases by grep),
`packages/core/src/document.test.ts` (11 `it(` cases by grep).

### 3. The export layer declares its **own structural interfaces** and does not import `core`

`packages/exporters/src/types.ts` defines `DocumentLike` / `SlideLike` / `ElementLike` as all-optional,
duck-typed shapes and documents that the package deliberately does not import `@auralide/core` "because the
core document model is not frozen yet". `index.ts` repeats it, and even re-declares its own `Layer` type
"structurally compatible with the `Layer` union owned by `@auralide/core`, without importing it".

Consequences, all observable today:

| Consequence                                | Observation                                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exporters survive a partially built document | Every field on `DocumentLike`/`SlideLike`/`ElementLike` is optional or nullable; `normalize.ts` supplies `UNTITLED_DOCUMENT`.                                    |
| Unknown element kinds are never silently dropped | `types.ts` states `'text'` renders as a paragraph and any other `kind` renders as a placeholder.                                                            |
| A field rename in `core` does not break exporters | `SlideLike.title` vs core's `Slide.name` already disagree — evidence that the boundary is real, and the adapter that maps core → `DocumentLike` lives outside both. |
| Element ids never become HTML `id` attributes | `types.ts` documents ids as opaque, so duplicate ids in the input cannot produce invalid markup.                                                                |

**Open inconsistency (not a decision):** `packages/exporters/package.json` still declares
`"@auralide/core": "workspace:*"`, while the source deliberately does not import it. The dependency is
declared but unused; either the adapter moves in (and uses it) or the dependency is dropped.

Evidence: `packages/exporters/src/types.ts`, `packages/exporters/src/index.ts`,
`packages/exporters/src/{html,markdown,plaintext,normalize}.ts`, `exporters.test.ts` (12 `it(` cases by grep),
and `git -C feat-exporters diff packages/exporters/package.json` (only a `"test": "vitest run"` script was
added; the dependency line was not touched). None of it is committed — `feat/exporters` is still at `c2247cb`
with these files untracked.

### 4. The renderer receives exactly one frozen, allow-listed, Zod-validated bridge

- One global, `window.auralide`, exposing `bridgeVersion` + `getRuntimeInfo()` + `ping(request)`; the surface
  is `Object.freeze`d and there is **no** generic `invoke(channel, …)` passthrough.
- `packages/../apps/desktop/src/shared/channels.ts` is the single allow-list (`IPC`, `IPC_ALLOW_LIST`,
  `BRIDGE_GLOBAL = 'auralide'`, `BRIDGE_VERSION = '1.0.0'`), kept free of runtime dependencies so the preload
  bundle stays tiny and auditable.
- The main process **refuses to register a handler for a channel that is not on the list** — `main.ts`
  throws `refusing to register a handler for a non-allow-listed IPC channel: <channel>`.
- Payload validation happens **only in the main process** (`src/shared/schemas.ts`, `z.strictObject`, zod);
  the preload "forwards, it does not decide". Strict schemas mean an unexpected field is a rejection, not
  something silently dropped.
- Window defaults are unchanged from ADR-0002: `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`, plus `will-navigate` and
  `setWindowOpenHandler` denials.

**Consolidation that happened during this window.** At 17:52 the desktop worktree contained *two* competing
bridges: a retained `src/preload/preload.cts` exposing `{getRuntimeInfo, echo}` on `auralide:echo`, and a new
`src/main/preload.ts` exposing `{bridgeVersion, getRuntimeInfo, ping}` on `auralide:ping`; `src/main/ipc.ts`
registered the `.cts` channel names with a hand-written `typeof message !== 'string'` check instead of the Zod
schema. At 17:54 the `.cts`, `src/main/ipc.ts` and `src/shared/csp.ts` were gone, leaving
`src/main/preload.ts` + `src/shared/{api,channels,schemas}.ts` as the single bridge, with registration inside
`main.ts` and a dynamic smoke script (`apps/desktop/test/smoke.electron.mjs`, `scripts/launch.mjs`). The
decision recorded here is the **end state**: one bridge, one allow-list, Zod in main.

### 5. Development and production CSP stay separate, and production is asserted from built output

Re-affirms ADR-0002 §1: development may add what Vite's dev server needs (`script-src 'unsafe-inline'` for
the React Refresh preamble, `connect-src ws://…`), production keeps `script-src 'self'` and is checked from
the built renderer rather than from the source that generates it. Because `shared/csp.ts` was removed in the
consolidation, **the single source of truth for the two policies must be re-established** — see the failing
check below.

## Consequences

**Positive**

- A node's identity is stable for its lifetime, so commands, history and (later) storage can address nodes by
  id instead of by position.
- Reversible commands make undo an exact round trip including insertion order, without storing document
  snapshots.
- The export layer cannot break when `core` renames a field, and unknown element kinds degrade to a
  placeholder instead of disappearing from the output.
- The renderer's capability surface is enumerable (3 keys, frozen) and every payload is validated on the
  trusted side.

**Negative / accepted costs**

- The prefix-based id scheme carries no compile-time protection against mixing id kinds; the branded
  alternative is parked, so that protection is *not* delivered in P1.
- `Command.invert` must be derivable from the pre-state; a command whose inverse needs data the model does
  not keep can only degrade to a labelled noop.
- The structural export contract pushes an adapter (core → `DocumentLike`) outside the exporters package,
  which has not been written yet — and the field mismatch (`Slide.name` vs `SlideLike.title`) is proof that
  the adapter is required, not optional.
- Payload validation is duplicated in shape between the schema module and the channel list; both must be
  edited together.

## What is NOT decided here

- Which of the two `core` implementations survives (tasks 1 and 4 in [`NEXT-TASKS.md`](../agents/NEXT-TASKS.md)).
- Whether `qa.audit.test.ts` (25 cases, untracked in `feat-p1-core-commands`) lives in `packages/core/src/`
  or in a QA-owned zone.
- The image element kind that `p1-plan.md` and ADR-0002 §3 promised: `ELEMENT_KINDS` in the delivered core is
  `['text', 'rect', 'ellipse']` and there is no image reference in the schema.
- The fate of `chore/ci-hardening` and `docs/p0-independent-audit`, which are at `c2247cb` with **zero**
  commits.
