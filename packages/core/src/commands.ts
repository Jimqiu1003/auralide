/**
 * Reversible commands and undo/redo history.
 *
 * A command knows how to run against a document and how to build its own inverse from the document
 * it is about to change. Nothing is mutated: `execute` swaps the history's current document for the
 * new immutable value, so undo and redo are exact round trips rather than best-effort patches.
 */
import {
  addElement,
  addSlide,
  elementPatchOf,
  findElement,
  findSlide,
  insertElement,
  insertSlide,
  removeElement,
  removeSlide,
  updateElement,
} from './document.js';
import type { DocumentError, Element, ElementPatch, Presentation, Slide } from './document.js';
import { err, ok } from './result.js';
import type { Result } from './result.js';

export interface Command {
  /** Short human-readable description, shown in history UI and used in test failures. */
  readonly label: string;
  readonly run: (doc: Presentation) => Result<Presentation, DocumentError>;
  /** Builds the command that reverses this one, given the document it is applied to. */
  readonly invert: (before: Presentation) => Command;
}

/** A command that changes nothing; used when an inverse can no longer be derived from the state. */
export const noopCommand = (label = 'noop'): Command => ({
  label,
  run: (doc) => ok(doc),
  invert: () => noopCommand(label),
});

export const insertSlideCommand = (slide: Slide, index: number): Command => ({
  label: `insert slide ${slide.id}`,
  run: (doc) => insertSlide(doc, slide, index),
  invert: () => removeSlideCommand(slide.id),
});

export const addSlideCommand = (slide: Slide): Command => ({
  label: `add slide "${slide.name}"`,
  run: (doc) => addSlide(doc, slide),
  invert: () => removeSlideCommand(slide.id),
});

export const removeSlideCommand = (slideId: string): Command => ({
  label: `remove slide ${slideId}`,
  run: (doc) => removeSlide(doc, slideId),
  invert: (before) => {
    const index = before.slides.findIndex((slide) => slide.id === slideId);
    const slide = index === -1 ? undefined : before.slides[index];

    return slide === undefined
      ? noopCommand(`no slide ${slideId} to restore`)
      : insertSlideCommand(slide, index);
  },
});

export const insertElementCommand = (
  slideId: string,
  element: Element,
  index: number,
): Command => ({
  label: `insert ${element.kind} ${element.id}`,
  run: (doc) => insertElement(doc, slideId, element, index),
  invert: () => removeElementCommand(slideId, element.id),
});

export const addElementCommand = (slideId: string, element: Element): Command => ({
  label: `add ${element.kind} ${element.id}`,
  run: (doc) => addElement(doc, slideId, element),
  invert: () => removeElementCommand(slideId, element.id),
});

export const removeElementCommand = (slideId: string, elementId: string): Command => ({
  label: `remove element ${elementId}`,
  run: (doc) => removeElement(doc, slideId, elementId),
  invert: (before) => {
    const slide = findSlide(before, slideId);
    const index = slide?.elements.findIndex((element) => element.id === elementId) ?? -1;
    const element = index === -1 ? undefined : slide?.elements[index];

    if (element === undefined) {
      return noopCommand(`no element ${elementId} to restore`);
    }

    return insertElementCommand(slideId, element, index);
  },
});

export const updateElementCommand = (
  slideId: string,
  elementId: string,
  patch: ElementPatch,
): Command => ({
  label: `update element ${elementId}`,
  run: (doc) => updateElement(doc, slideId, elementId, patch),
  invert: (before) => {
    const previous = findElement(before, slideId, elementId);

    return previous === undefined
      ? noopCommand(`no element ${elementId} to restore`)
      : updateElementCommand(slideId, elementId, elementPatchOf(previous));
  },
});

interface HistoryEntry {
  readonly label: string;
  readonly command: Command;
  readonly inverse: Command;
}

/**
 * A linear edit history over one immutable presentation.
 *
 * `execute` clears the redo stack (the usual editor contract), a failed command leaves both the
 * document and the stacks untouched, and `undo`/`redo` return an error instead of throwing when
 * there is nothing to do.
 */
export class DocumentHistory {
  #doc: Presentation;
  #undoStack: HistoryEntry[] = [];
  #redoStack: HistoryEntry[] = [];

  constructor(doc: Presentation) {
    this.#doc = doc;
  }

  get current(): Presentation {
    return this.#doc;
  }

  get canUndo(): boolean {
    return this.#undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.#redoStack.length > 0;
  }

  /** Labels of the commands that `undo` would reverse, newest first. */
  get undoLabels(): readonly string[] {
    return this.#undoStack.map((entry) => entry.label).reverse();
  }

  execute(command: Command): Result<Presentation, DocumentError> {
    const result = command.run(this.#doc);

    if (!result.ok) {
      return result;
    }

    this.#undoStack.push({ label: command.label, command, inverse: command.invert(this.#doc) });
    this.#redoStack = [];
    this.#doc = result.value;

    return ok(this.#doc);
  }

  undo(): Result<Presentation, DocumentError> {
    const entry = this.#undoStack.pop();

    if (entry === undefined) {
      return err({ code: 'nothing-to-undo', message: 'The history holds no command to undo' });
    }

    const result = entry.inverse.run(this.#doc);

    if (!result.ok) {
      this.#undoStack.push(entry);

      return result;
    }

    this.#redoStack.push(entry);
    this.#doc = result.value;

    return ok(this.#doc);
  }

  redo(): Result<Presentation, DocumentError> {
    const entry = this.#redoStack.pop();

    if (entry === undefined) {
      return err({ code: 'nothing-to-redo', message: 'The history holds no command to redo' });
    }

    const result = entry.command.run(this.#doc);

    if (!result.ok) {
      this.#redoStack.push(entry);

      return result;
    }

    this.#undoStack.push(entry);
    this.#doc = result.value;

    return ok(this.#doc);
  }
}

/** Convenience factory for a history over `doc`. */
export const createDocumentHistory = (doc: Presentation): DocumentHistory => new DocumentHistory(doc);
