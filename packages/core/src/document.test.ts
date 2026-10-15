import { describe, expect, it } from 'vitest';

import {
  addElement,
  addSlide,
  createPresentation,
  createShapeElement,
  createSlide,
  createTextElement,
  findElement,
  insertElement,
  parseElement,
  parsePresentation,
  presentationSchema,
  removeElement,
  removeSlide,
  updateElement,
} from './document.js';
import type { Element, Presentation } from './document.js';
import type { Result } from './result.js';

const unwrap = <T, E>(result: Result<T, E>): T => {
  if (!result.ok) {
    throw new Error(`expected a success result, got ${JSON.stringify(result.error)}`);
  }

  return result.value;
};

const failure = <T, E>(result: Result<T, E>): E => {
  if (result.ok) {
    throw new Error('expected a failure result');
  }

  return result.error;
};

const elementsOf = (doc: Presentation, slideId: string): readonly Element[] =>
  doc.slides.find((slide) => slide.id === slideId)?.elements ?? [];

const textOf = (doc: Presentation, slideId: string, elementId: string): string | undefined => {
  const element = findElement(doc, slideId, elementId);

  return element?.kind === 'text' ? element.text : undefined;
};

const baseSlideId = 'sld_base';
const baseTextId = 'txt_base';

const baseDoc = (): Presentation =>
  createPresentation({
    id: 'prs_base',
    title: 'Deck',
    slides: [
      createSlide({
        id: baseSlideId,
        name: 'Intro',
        elements: [
          createTextElement({
            id: baseTextId,
            text: 'Hello',
            x: 0,
            y: 0,
            width: 200,
            height: 60,
          }),
        ],
      }),
    ],
  });

describe('presentation model', () => {
  it('creates a presentation that satisfies its own schema', () => {
    const doc = baseDoc();

    expect(doc.id).toBe('prs_base');
    expect(doc.title).toBe('Deck');
    expect(doc.slides).toHaveLength(1);
    expect(presentationSchema.safeParse(doc).success).toBe(true);
    expect(presentationSchema.parse(doc)).toEqual(doc);
  });

  it('assigns defaults and distinct ids to generated nodes', () => {
    const first = createTextElement({ text: 'a', x: 0, y: 0, width: 10, height: 10 });
    const second = createTextElement({ text: 'b', x: 0, y: 0, width: 10, height: 10 });
    const shape = createShapeElement({
      kind: 'rect',
      fill: '#ffffff',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
    const slide = createSlide();
    const doc = createPresentation();

    expect(first.id).toMatch(/^txt_/);
    expect(shape.id).toMatch(/^rect_/);
    expect(slide.id).toMatch(/^sld_/);
    expect(doc.id).toMatch(/^prs_/);
    expect(first.fontSize).toBe(16);
    expect(doc.title).toBe('Untitled');
    expect(slide.name).toBe('Slide');
    expect(new Set([first.id, second.id, shape.id, slide.id, doc.id]).size).toBe(5);
  });

  it('adds a slide and an element without mutating the previous document', () => {
    const doc = baseDoc();
    const withSlide = unwrap(addSlide(doc, createSlide({ id: 'sld_second', name: 'Second' })));
    const text = createTextElement({ id: 'txt_second', text: 'World', x: 10, y: 10, width: 80, height: 20 });
    const next = unwrap(addElement(withSlide, 'sld_second', text));

    expect(doc.slides).toHaveLength(1);
    expect(next.slides).toHaveLength(2);
    expect(elementsOf(next, 'sld_second')).toEqual([
      {
        kind: 'text',
        id: 'txt_second',
        x: 10,
        y: 10,
        width: 80,
        height: 20,
        text: 'World',
        fontSize: 16,
      },
    ]);
    expect(elementsOf(doc, baseSlideId)).toHaveLength(1);
  });

  it('updates an element in place while its id stays stable', () => {
    const doc = baseDoc();
    const before = findElement(doc, baseSlideId, baseTextId);
    const updated = unwrap(updateElement(doc, baseSlideId, baseTextId, { text: 'Hello, world', x: 42 }));

    expect(before).toBeDefined();
    expect(findElement(updated, baseSlideId, baseTextId)).toEqual({
      ...before,
      text: 'Hello, world',
      x: 42,
    });
    expect(findElement(updated, baseSlideId, baseTextId)?.id).toBe(baseTextId);
    expect(textOf(doc, baseSlideId, baseTextId)).toBe('Hello');
  });

  it('keeps element order when inserting at an index and clamps out-of-range indexes', () => {
    const doc = baseDoc();
    const middle = createShapeElement({
      kind: 'ellipse',
      id: 'ell_middle',
      fill: '#000000',
      x: 1,
      y: 1,
      width: 5,
      height: 5,
    });
    const inserted = unwrap(insertElement(doc, baseSlideId, middle, 0));
    const clamped = unwrap(insertElement(inserted, baseSlideId, createTextElement({ id: 'txt_last', text: 'z', x: 0, y: 0, width: 1, height: 1 }), 99));

    expect(elementsOf(inserted, baseSlideId).map((element) => element.id)).toEqual(['ell_middle', baseTextId]);
    expect(elementsOf(clamped, baseSlideId).map((element) => element.id)).toEqual([
      'ell_middle',
      baseTextId,
      'txt_last',
    ]);
  });

  it('deletes an element and a slide', () => {
    const doc = baseDoc();
    const withoutElement = unwrap(removeElement(doc, baseSlideId, baseTextId));

    expect(elementsOf(withoutElement, baseSlideId)).toHaveLength(0);
    expect(elementsOf(doc, baseSlideId)).toHaveLength(1);
    expect(unwrap(removeSlide(doc, baseSlideId)).slides).toHaveLength(0);
  });
});

describe('document validation', () => {
  it('rejects an update that fails schema validation', () => {
    const doc = baseDoc();
    const negativeWidth = failure(updateElement(doc, baseSlideId, baseTextId, { width: -10 }));
    const unknownField = failure(updateElement(doc, baseSlideId, baseTextId, { colour: 'red' } as never));
    const wrongKind = failure(updateElement(doc, baseSlideId, baseTextId, { fill: '#ff0000' } as never));

    expect(negativeWidth.code).toBe('invalid-element');
    expect(negativeWidth.issues?.some((issue) => issue.startsWith('width'))).toBe(true);
    expect(unknownField.code).toBe('invalid-element');
    expect(wrongKind.code).toBe('invalid-element');
    expect(textOf(doc, baseSlideId, baseTextId)).toBe('Hello');
  });

  it('rejects a duplicate element id instead of silently overwriting', () => {
    const doc = baseDoc();
    const duplicate = createTextElement({ id: baseTextId, text: 'dup', x: 0, y: 0, width: 10, height: 10 });
    const result = addElement(doc, baseSlideId, duplicate);

    expect(failure(result).code).toBe('invalid-element');
    expect(elementsOf(doc, baseSlideId)).toHaveLength(1);
  });

  it('reports a malformed slide as a document-level failure, not an element failure', () => {
    const doc = baseDoc();
    const malformed = failure(addSlide(doc, { id: 'sld_bad', name: '', elements: [] }));

    expect(malformed.code).toBe('invalid-document');
    expect(malformed.issues?.some((issue) => issue.startsWith('name'))).toBe(true);
  });

  it('ignores id and kind arriving inside a runtime patch, so identity survives an update', () => {
    const doc = baseDoc();
    const hijacked = unwrap(
      updateElement(doc, baseSlideId, baseTextId, { id: 'txt_hijacked', kind: 'rect' } as never),
    );

    expect(findElement(hijacked, baseSlideId, baseTextId)?.id).toBe(baseTextId);
    expect(findElement(hijacked, baseSlideId, baseTextId)?.kind).toBe('text');
    expect(findElement(hijacked, baseSlideId, 'txt_hijacked')).toBeUndefined();
  });

  it('reports missing slides and elements with distinct error codes', () => {
    const doc = baseDoc();
    const missingSlide = createTextElement({ text: 'x', x: 0, y: 0, width: 1, height: 1 });

    expect(failure(addElement(doc, 'sld_absent', missingSlide)).code).toBe('slide-not-found');
    expect(failure(removeSlide(doc, 'sld_absent')).code).toBe('slide-not-found');
    expect(failure(removeElement(doc, baseSlideId, 'txt_absent')).code).toBe('element-not-found');
    expect(failure(updateElement(doc, baseSlideId, 'txt_absent', { x: 1 })).code).toBe('element-not-found');
    expect(failure(updateElement(doc, 'sld_absent', baseTextId, { x: 1 })).code).toBe('slide-not-found');
  });

  it('validates unknown input before it enters the model', () => {
    const invalidDoc = parsePresentation({
      id: 'prs_x',
      title: 'Deck',
      slides: [
        {
          id: 'sld_x',
          name: 'Intro',
          elements: [
            { kind: 'text', id: 'txt_x', x: 0, y: 0, width: -1, height: 10, text: 'x', fontSize: 16 },
          ],
        },
      ],
    });
    const error = failure(invalidDoc);

    expect(error.code).toBe('invalid-document');
    expect(error.issues?.length).toBeGreaterThan(0);
    expect(error.issues?.[0]).toContain('width');
    expect(failure(parsePresentation({ title: '' })).code).toBe('invalid-document');
  });

  it('validates a single element round trip', () => {
    const element = createShapeElement({
      kind: 'ellipse',
      id: 'ell_1',
      fill: '#123456',
      x: 0,
      y: 0,
      width: 20,
      height: 20,
    });

    expect(unwrap(parseElement(element))).toEqual(element);
    expect(unwrap(parseElement(JSON.parse(JSON.stringify(element))))).toEqual(element);
    expect(failure(parseElement({ kind: 'triangle', id: 'tri_1' })).code).toBe('invalid-element');
    expect(failure(parseElement('not an element')).issues?.length).toBeGreaterThan(0);
  });
});
