import type { DocumentLike, ElementLike, SlideLike } from './types.js';

/**
 * Normalised view of a document, shared by every renderer.
 *
 * Invariants after normalisation:
 * - `title` is always a non-empty string (`'Untitled presentation'` fallback).
 * - every slide has a non-empty title (`Slide N` fallback).
 * - element kind is always a non-empty string (`'unknown'` fallback).
 * - `text` is `null` for elements without usable text.
 */

export interface NormalizedElement {
  readonly id: string;
  readonly kind: string;
  readonly text: string | null;
}

export interface NormalizedSlide {
  readonly title: string;
  readonly elements: readonly NormalizedElement[];
}

export interface NormalizedDocument {
  readonly title: string;
  readonly slides: readonly NormalizedSlide[];
}

export const UNTITLED_DOCUMENT = 'Untitled presentation';

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

const id = (value: unknown): string => (typeof value === 'string' ? value : '');

function normalizeElement(element: ElementLike | null | undefined): NormalizedElement {
  return {
    id: id(element?.id),
    kind: text(element?.kind) ?? 'unknown',
    text: text(element?.text),
  };
}

function normalizeSlide(slide: SlideLike | null | undefined, index: number): NormalizedSlide {
  const elements = Array.isArray(slide?.elements) ? slide.elements : [];
  return {
    title: text(slide?.title) ?? `Slide ${String(index + 1)}`,
    elements: elements.map((element) => normalizeElement(element)),
  };
}

/** Defensive normalisation: tolerates missing fields, wrong types and empty collections. */
export function normalizeDocument(document: DocumentLike | null | undefined): NormalizedDocument {
  const slides = Array.isArray(document?.slides) ? document.slides : [];
  return {
    title: text(document?.title) ?? UNTITLED_DOCUMENT,
    slides: slides.map((slide, index) => normalizeSlide(slide, index)),
  };
}
