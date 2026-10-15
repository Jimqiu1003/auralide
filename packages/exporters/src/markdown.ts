import { normalizeDocument, type NormalizedElement } from './normalize.js';
import type { DocumentLike } from './types.js';

/** Visible placeholder for an element the exporter cannot render as prose. */
export const placeholderLabel = (element: NormalizedElement): string =>
  element.id.length > 0 ? `[${element.kind} #${element.id}]` : `[${element.kind}]`;

/**
 * Markdown exporter.
 *
 * Mapping: document -> `#` heading, slide -> `##` heading, `text` element -> paragraph,
 * every other kind -> placeholder line. Text is emitted verbatim (Markdown needs no escaping);
 * newlines inside an element stay part of its paragraph.
 */
export function toMarkdown(document: DocumentLike | null | undefined): string {
  const normalized = normalizeDocument(document);
  const blocks: string[] = [`# ${normalized.title}`];

  for (const slide of normalized.slides) {
    blocks.push(`## ${slide.title}`);
    for (const element of slide.elements) {
      if (element.kind === 'text') {
        if (element.text !== null) blocks.push(element.text);
        continue;
      }
      blocks.push(placeholderLabel(element));
    }
  }

  return `${blocks.join('\n\n')}\n`;
}
