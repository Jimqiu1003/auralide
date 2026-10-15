/**
 * The P1 structured document model: `Presentation` → `Slide` → `Element`.
 *
 * This module owns the shape of a document, its Zod schemas and pure, immutable operations.
 * Raw HTML is never the source of truth: HTML is one import/export format for this model.
 *
 * Every operation returns a `Result` and never mutates its input, so the same functions serve the
 * editor UI, the command layer and future persistence unchanged.
 */
import { z } from 'zod';

import { createId } from './id.js';
import { err, ok } from './result.js';
import type { Result } from './result.js';

/** Element kinds the model understands today. */
export const ELEMENT_KINDS = ['text', 'rect', 'ellipse'] as const;

/** Element kinds drawn as a closed shape rather than as a run of text. */
export const SHAPE_KINDS = ['rect', 'ellipse'] as const;

const idSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, 'must contain only letters, digits, "_" or "-"');

/**
 * Geometry shared by every element. Coordinates are in document units, independent of any device
 * pixel ratio: the renderer maps them onto the screen, the model never does.
 */
const geometryShape = {
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
};

export const textElementSchema = z.strictObject({
  kind: z.literal('text'),
  id: idSchema,
  ...geometryShape,
  text: z.string(),
  fontSize: z.number().positive(),
});

export const shapeElementSchema = z.strictObject({
  kind: z.enum(SHAPE_KINDS),
  id: idSchema,
  ...geometryShape,
  fill: z.string().min(1),
});

export const elementSchema = z.discriminatedUnion('kind', [textElementSchema, shapeElementSchema]);

export const slideSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  elements: z.array(elementSchema),
});

export const presentationSchema = z.strictObject({
  id: idSchema,
  title: z.string().min(1),
  slides: z.array(slideSchema),
});

export type TextElement = z.infer<typeof textElementSchema>;
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type Element = z.infer<typeof elementSchema>;
export type Slide = z.infer<typeof slideSchema>;
export type Presentation = z.infer<typeof presentationSchema>;

/** Input accepted by {@link createTextElement}. `id` is optional and stable once assigned. */
export interface TextElementInit {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fontSize?: number;
  readonly id?: string;
}

/** Input accepted by {@link createShapeElement}. */
export interface ShapeElementInit {
  readonly kind: (typeof SHAPE_KINDS)[number];
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fill: string;
  readonly id?: string;
}

export interface SlideInit {
  readonly name?: string;
  readonly elements?: readonly Element[];
  readonly id?: string;
}

export interface PresentationInit {
  readonly title?: string;
  readonly slides?: readonly Slide[];
  readonly id?: string;
}

/**
 * A partial update for an existing element. `id` and `kind` are deliberately excluded: an element
 * never changes identity or kind in place.
 */
export type ElementPatch =
  | Partial<Omit<TextElement, 'id' | 'kind'>>
  | Partial<Omit<ShapeElement, 'id' | 'kind'>>;

export type DocumentErrorCode =
  | 'invalid-document'
  | 'invalid-element'
  | 'slide-not-found'
  | 'element-not-found'
  | 'nothing-to-undo'
  | 'nothing-to-redo';

export interface DocumentError {
  readonly code: DocumentErrorCode;
  readonly message: string;
  /** Human-readable Zod issues, present only for validation failures. */
  readonly issues?: readonly string[];
}

const documentError = (
  code: DocumentErrorCode,
  message: string,
  issues?: readonly string[],
): DocumentError => (issues === undefined ? { code, message } : { code, message, issues });

const describeIssues = (error: z.ZodError): string[] =>
  error.issues.map((issue) => `${issue.path.join('.') || '<root>'}: ${issue.message}`);

/** Validates unknown input (persisted JSON, HTML bridge output) as a presentation. */
export const parsePresentation = (
  value: unknown,
): Result<Presentation, DocumentError> => {
  const parsed = presentationSchema.safeParse(value);

  return parsed.success
    ? ok(parsed.data)
    : err(
        documentError('invalid-document', 'Presentation failed validation', describeIssues(parsed.error)),
      );
};

/** Validates unknown input as a single element. */
export const parseElement = (value: unknown): Result<Element, DocumentError> => {
  const parsed = elementSchema.safeParse(value);

  return parsed.success
    ? ok(parsed.data)
    : err(documentError('invalid-element', 'Element failed validation', describeIssues(parsed.error)));
};

export const createTextElement = (init: TextElementInit): TextElement =>
  textElementSchema.parse({
    kind: 'text',
    id: init.id ?? createId('txt'),
    x: init.x,
    y: init.y,
    width: init.width,
    height: init.height,
    text: init.text,
    fontSize: init.fontSize ?? 16,
  });

export const createShapeElement = (init: ShapeElementInit): ShapeElement =>
  shapeElementSchema.parse({
    kind: init.kind,
    id: init.id ?? createId(init.kind),
    x: init.x,
    y: init.y,
    width: init.width,
    height: init.height,
    fill: init.fill,
  });

export const createSlide = (init: SlideInit = {}): Slide =>
  slideSchema.parse({
    id: init.id ?? createId('sld'),
    name: init.name ?? 'Slide',
    elements: [...(init.elements ?? [])],
  });

export const createPresentation = (init: PresentationInit = {}): Presentation =>
  presentationSchema.parse({
    id: init.id ?? createId('prs'),
    title: init.title ?? 'Untitled',
    slides: [...(init.slides ?? [])],
  });

/** Finds a slide, or `undefined` when the id is not part of the document. */
export const findSlide = (doc: Presentation, slideId: string): Slide | undefined =>
  doc.slides.find((slide) => slide.id === slideId);

/** Finds an element inside a slide, or `undefined`. */
export const findElement = (
  doc: Presentation,
  slideId: string,
  elementId: string,
): Element | undefined => findSlide(doc, slideId)?.elements.find((element) => element.id === elementId);

const replaceSlide = (
  doc: Presentation,
  slideId: string,
  update: (slide: Slide) => Slide,
): Result<Presentation, DocumentError> => {
  const index = doc.slides.findIndex((slide) => slide.id === slideId);

  if (index === -1) {
    return err(documentError('slide-not-found', `No slide with id "${slideId}"`));
  }

  return ok({ ...doc, slides: doc.slides.map((slide, at) => (at === index ? update(slide) : slide)) });
};

/**
 * Inserts a slide into the presentation. `index` is clamped to the document bounds and defaults to
 * the end, which keeps undo/redo able to restore a removed slide at its original position.
 */
export const insertSlide = (
  doc: Presentation,
  slide: Slide,
  index?: number,
): Result<Presentation, DocumentError> => {
  const parsed = slideSchema.safeParse(slide);

  if (!parsed.success) {
    return err(
      documentError('invalid-document', 'Slide failed validation', describeIssues(parsed.error)),
    );
  }

  if (findSlide(doc, parsed.data.id) !== undefined) {
    return err(documentError('invalid-document', `Slide id "${parsed.data.id}" already exists`));
  }

  const at = index === undefined ? doc.slides.length : Math.min(Math.max(index, 0), doc.slides.length);
  const slides = [...doc.slides];
  slides.splice(at, 0, parsed.data);

  return ok({ ...doc, slides });
};

/** Appends a slide to the presentation. */
export const addSlide = (doc: Presentation, slide: Slide): Result<Presentation, DocumentError> =>
  insertSlide(doc, slide);

export const removeSlide = (
  doc: Presentation,
  slideId: string,
): Result<Presentation, DocumentError> =>
  findSlide(doc, slideId) === undefined
    ? err(documentError('slide-not-found', `No slide with id "${slideId}"`))
    : ok({ ...doc, slides: doc.slides.filter((slide) => slide.id !== slideId) });

/**
 * Inserts an element into a slide. `index` is clamped to the slide bounds and defaults to the end,
 * which keeps undo/redo able to restore a removed element at its original position.
 */
export const insertElement = (
  doc: Presentation,
  slideId: string,
  element: Element,
  index?: number,
): Result<Presentation, DocumentError> => {
  const parsed = elementSchema.safeParse(element);

  if (!parsed.success) {
    return err(
      documentError('invalid-element', 'Element failed validation', describeIssues(parsed.error)),
    );
  }

  const slide = findSlide(doc, slideId);

  if (slide === undefined) {
    return err(documentError('slide-not-found', `No slide with id "${slideId}"`));
  }

  if (slide.elements.some((existing) => existing.id === parsed.data.id)) {
    return err(documentError('invalid-element', `Element id "${parsed.data.id}" already exists`));
  }

  const at = index === undefined ? slide.elements.length : Math.min(Math.max(index, 0), slide.elements.length);

  return replaceSlide(doc, slideId, (current) => {
    const elements = [...current.elements];
    elements.splice(at, 0, parsed.data);

    return { ...current, elements };
  });
};

/** Appends an element to a slide. */
export const addElement = (
  doc: Presentation,
  slideId: string,
  element: Element,
): Result<Presentation, DocumentError> => insertElement(doc, slideId, element);

export const removeElement = (
  doc: Presentation,
  slideId: string,
  elementId: string,
): Result<Presentation, DocumentError> => {
  const slide = findSlide(doc, slideId);

  if (slide === undefined) {
    return err(documentError('slide-not-found', `No slide with id "${slideId}"`));
  }

  if (!slide.elements.some((element) => element.id === elementId)) {
    return err(documentError('element-not-found', `No element with id "${elementId}"`));
  }

  return replaceSlide(doc, slideId, (current) => ({
    ...current,
    elements: current.elements.filter((element) => element.id !== elementId),
  }));
};

/**
 * Applies a patch to an element and re-validates the result. Unknown keys, wrong-kind fields and
 * out-of-range values are rejected instead of silently entering the document.
 *
 * `id` and `kind` are forced back to the current values before validation: a patch arriving from
 * JSON or an agent payload cannot rewrite the identity of the node it targets, so commands, undo
 * and persistence keep addressing it by the id it was created with.
 */
export const updateElement = (
  doc: Presentation,
  slideId: string,
  elementId: string,
  patch: ElementPatch,
): Result<Presentation, DocumentError> => {
  const current = findElement(doc, slideId, elementId);

  if (current === undefined) {
    if (findSlide(doc, slideId) === undefined) {
      return err(documentError('slide-not-found', `No slide with id "${slideId}"`));
    }

    return err(documentError('element-not-found', `No element with id "${elementId}"`));
  }

  const parsed = elementSchema.safeParse({
    ...current,
    ...patch,
    id: current.id,
    kind: current.kind,
  });

  if (!parsed.success) {
    return err(
      documentError(
        'invalid-element',
        `Element "${elementId}" patch failed validation`,
        describeIssues(parsed.error),
      ),
    );
  }

  return replaceSlide(doc, slideId, (slide) => ({
    ...slide,
    elements: slide.elements.map((element) => (element.id === elementId ? parsed.data : element)),
  }));
};

/** The patch that restores `element` to its current values, used for command inversion. */
export const elementPatchOf = (element: Element): ElementPatch =>
  element.kind === 'text'
    ? {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        text: element.text,
        fontSize: element.fontSize,
      }
    : {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
        fill: element.fill,
      };
