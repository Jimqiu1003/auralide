import type { Layer } from '@auralide/core';

/**
 * Layer declaration used by architecture tooling and boundary checks.
 *
 * The P1 module behind this boundary is the pure HTML sanitizer: untrusted
 * imported HTML must pass through {@link sanitizeHtml} before it reaches the
 * document model or the renderer.
 */
export const layer: Layer = 'html-bridge';

export {
  DEFAULT_ALLOWED_ATTRIBUTES,
  DEFAULT_ALLOWED_TAGS,
  GLOBAL_ATTRIBUTES,
  decodeEntities,
  isSafeStyleValue,
  isSafeUrl,
  sanitizeHtml,
} from './sanitize.js';
export type { SanitizeOptions } from './sanitize.js';
