# @auralide/core

Document model, command layer and validation primitives. The package is independent of Electron,
React and Node.js APIs, so the same code runs in the editor UI, in tests and (later) in the main
process.

## Document model

```
Presentation { id, title, slides: Slide[] }
Slide        { id, name, elements: Element[] }
Element      = TextElement { kind: 'text', text, fontSize, … }
             | ShapeElement { kind: 'rect' | 'ellipse', fill, … }
```

Every node carries an id produced by `createIdFactory()` (`src/id.ts`). The prefix names the kind
(`prs_…`, `sld_…`, `txt_…`, `rect_…`), the suffix is random, and **assigning an id happens once**:
`updateElement` never accepts `id` or `kind` in a patch, so commands, undo/redo and future
persistence can address a node by id for its whole life.

Raw HTML is not the source of truth. HTML is one import/export format for this model.

## Operations

`src/document.ts` holds the Zod schemas (`presentationSchema`, `slideSchema`, `elementSchema`) and
pure, immutable operations that return `Result<Presentation, DocumentError>`:

| Export                                  | Purpose                                                      |
| --------------------------------------- | ------------------------------------------------------------ |
| `createPresentation` / `createSlide` / `createTextElement` / `createShapeElement` | Factories; parse through their schema |
| `parsePresentation` / `parseElement`     | Validate unknown input (persisted JSON, HTML bridge output)  |
| `addSlide` / `removeSlide`               | Structural edits at the presentation level                   |
| `addElement` / `insertElement`           | Append, or insert at an index (used to restore order)        |
| `updateElement` / `removeElement`        | Patch (re-validated) or delete one element                   |
| `findSlide` / `findElement`              | Lookup by stable id                                          |

No operation mutates its input, and none throws for expected failures — see the error codes in
`DocumentErrorCode`: `invalid-document`, `invalid-element`, `slide-not-found`, `element-not-found`,
`nothing-to-undo`, `nothing-to-redo`.

## Reversible commands

`src/commands.ts` wraps those operations in `Command`:

```ts
interface Command {
  readonly label: string;
  readonly run: (doc: Presentation) => Result<Presentation, DocumentError>;
  readonly invert: (before: Presentation) => Command;
}
```

`invert` derives the opposite command from the document it is about to change, which is what makes
round trips exact: undoing `removeElement` re-inserts the element **at its original index**, and
undoing `updateElement` restores the previous field values.

`DocumentHistory` (created with `createDocumentHistory`) holds the current document plus the undo and
redo stacks. `execute` clears the redo stack, a failed command leaves document and stacks untouched,
and `undo`/`redo` on an empty stack return an error instead of throwing.

## Checks

```powershell
pnpm --filter @auralide/core test        # vitest run
pnpm --filter @auralide/core typecheck   # tsc -p tsconfig.json
pnpm --filter @auralide/core lint        # eslint .
pnpm --filter @auralide/core build       # tsc -p tsconfig.build.json
```

`src/document.test.ts` and `src/commands.test.ts` cover creation, model-free updates, deletion, id
stability, insertion order, every validation failure path and undo/redo round trips.
