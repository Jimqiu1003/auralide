/**
 * Minimal structural contract for the export layer.
 *
 * This package deliberately does **not** import `@auralide/core`: the core document model is still
 * being frozen by the core agent, so the exporters declare their own structural (duck-typed)
 * interfaces and accept anything that matches them.
 *
 * Integration points and assumptions (verify against `packages/core` before wiring):
 * - `DocumentLike` ~ core `Document`: `{ id, title, slides }`.
 * - `SlideLike`    ~ core `Slide`:    `{ id, title, elements }`.
 * - `ElementLike`  ~ core `Element`:  `{ id, kind, text }`.
 * - `kind` is a free-form string. `'text'` renders as a paragraph, `'shape'` (and any other kind)
 *   renders as a placeholder so that unknown elements are never silently dropped.
 * - `title`, `text` and the collections are optional/nullable here on purpose: the exporters must
 *   survive partially built documents. The adapter in `apps/desktop` maps core objects onto these
 *   shapes; if core renames a field, the adapter changes, not this package.
 * - `id` values are treated as opaque and are never used as HTML `id` attributes, so duplicate ids
 *   in the input cannot produce invalid markup.
 */

/** A single element inside a slide. */
export interface ElementLike {
  readonly id?: string | null;
  readonly kind?: string | null;
  readonly text?: string | null;
}

/** A slide, i.e. one section of the presentation. */
export interface SlideLike {
  readonly id?: string | null;
  readonly title?: string | null;
  readonly elements?: readonly ElementLike[] | null;
}

/** A structured presentation document. */
export interface DocumentLike {
  readonly id?: string | null;
  readonly title?: string | null;
  readonly slides?: readonly SlideLike[] | null;
}

/** Render targets supported by this package. */
export type ExportFormat = 'markdown' | 'html' | 'plaintext';
