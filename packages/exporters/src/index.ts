/**
 * Auralide export layer: structured presentation document -> Markdown / HTML / plain text.
 *
 * The renderers are pure functions over `DocumentLike` (see `./types.ts`). This package does **not**
 * import `@auralide/core`: the core document model is not frozen yet, so the structural contract is
 * declared locally and the adapter that maps core objects onto it lives outside this package.
 */

/**
 * Layer declaration used by architecture tooling and boundary checks.
 *
 * Structurally compatible with the `Layer` union owned by `@auralide/core`, without importing it
 * (see the integration note in `./types.ts`).
 */
export type Layer = 'exporters';

export const layer: Layer = 'exporters';

export { escapeHtml, toHtml } from './html.js';
export { toMarkdown } from './markdown.js';
export { toPlainText } from './plaintext.js';
export { UNTITLED_DOCUMENT } from './normalize.js';
export type { DocumentLike, ElementLike, ExportFormat, SlideLike } from './types.js';
