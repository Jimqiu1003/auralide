import { placeholderLabel } from './markdown.js';
import { normalizeDocument } from './normalize.js';
import type { DocumentLike } from './types.js';

/**
 * Plain-text exporter.
 *
 * Mapping: document -> title underlined with `=`, slide -> title underlined with `-`,
 * `text` element -> paragraph, every other kind -> placeholder line.
 */
export function toPlainText(document: DocumentLike | null | undefined): string {
  const normalized = normalizeDocument(document);
  const lines: string[] = [normalized.title, '='.repeat(normalized.title.length)];

  for (const slide of normalized.slides) {
    lines.push('', slide.title, '-'.repeat(slide.title.length));
    for (const element of slide.elements) {
      if (element.kind === 'text') {
        if (element.text !== null) lines.push('', element.text);
        continue;
      }
      lines.push('', placeholderLabel(element));
    }
  }

  return `${lines.join('\n')}\n`;
}
