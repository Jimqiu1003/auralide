import { placeholderLabel } from './markdown.js';
import { normalizeDocument } from './normalize.js';
import type { DocumentLike } from './types.js';

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escape every HTML-significant character (`& < > " '`).
 *
 * Every piece of document text — element text, titles, element kinds, ids used in attributes —
 * goes through this function. Output HTML is escaped-only: no markup is ever copied verbatim from
 * the document.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

const attribute = (value: string): string => escapeHtml(value);

/**
 * Semantic HTML exporter.
 *
 * Mapping: document -> `<h1>` in a `<header>`, slide -> `<article class="slide">` with `<h2>`,
 * `text` element -> `<p>`, every other kind -> `<div class="placeholder" data-kind="...">`.
 * Element ids are emitted as `data-element-id`, never as `id`, so duplicate ids cannot produce
 * invalid markup.
 */
export function toHtml(document: DocumentLike | null | undefined): string {
  const normalized = normalizeDocument(document);
  const lines: string[] = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    `<title>${escapeHtml(normalized.title)}</title>`,
    '</head>',
    '<body>',
    '<header>',
    `<h1>${escapeHtml(normalized.title)}</h1>`,
    '</header>',
    '<main>',
  ];

  for (const slide of normalized.slides) {
    const slideAttribute =
      slide.title.length > 0 ? ` data-slide-title="${attribute(slide.title)}"` : '';
    lines.push(`<article class="slide"${slideAttribute}>`);
    lines.push(`<h2>${escapeHtml(slide.title)}</h2>`);
    for (const element of slide.elements) {
      const idAttribute =
        element.id.length > 0 ? ` data-element-id="${attribute(element.id)}"` : '';
      if (element.kind === 'text') {
        if (element.text !== null) lines.push(`<p${idAttribute}>${escapeHtml(element.text)}</p>`);
        continue;
      }
      lines.push(
        `<div class="placeholder" data-kind="${attribute(element.kind)}"${idAttribute}>${escapeHtml(
          placeholderLabel(element),
        )}</div>`,
      );
    }
    lines.push('</article>');
  }

  lines.push('</main>', '</body>', '</html>');
  return `${lines.join('\n')}\n`;
}
