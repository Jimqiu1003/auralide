import { describe, expect, it } from 'vitest';

import {
  addElementCommand,
  addSlideCommand,
  createDocumentHistory,
  removeElementCommand,
  removeSlideCommand,
  updateElementCommand,
} from './commands.js';
import {
  createPresentation,
  createShapeElement,
  createSlide,
  createTextElement,
  findElement,
  parsePresentation,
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

const slideId = 'sld_1';

const text = (id: string, value: string): Element =>
  createTextElement({ id, text: value, x: 0, y: 0, width: 100, height: 40 });

const doc = (): Presentation =>
  createPresentation({
    id: 'prs_1',
    title: 'Deck',
    slides: [createSlide({ id: slideId, name: 'Intro', elements: [text('txt_1', 'Hello')] })],
  });

describe('undo / redo', () => {
  it('round-trips an add through undo and redo', () => {
    const before = doc();
    const history = createDocumentHistory(before);

    const after = unwrap(history.execute(addElementCommand(slideId, text('txt_2', 'World'))));

    expect(after.slides[0]?.elements).toHaveLength(2);
    expect(history.canUndo).toBe(true);
    expect(history.canRedo).toBe(false);

    const undone = unwrap(history.undo());

    expect(undone).toEqual(before);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(true);

    const redone = unwrap(history.redo());

    expect(redone).toEqual(after);
    expect(history.current).toEqual(after);
  });

  it('round-trips an update back to the exact previous values', () => {
    const before = doc();
    const history = createDocumentHistory(before);

    const after = unwrap(history.execute(updateElementCommand(slideId, 'txt_1', { text: 'Changed', x: 33 })));

    expect(findElement(after, slideId, 'txt_1')).toEqual({
      ...findElement(before, slideId, 'txt_1'),
      text: 'Changed',
      x: 33,
    });
    expect(unwrap(history.undo())).toEqual(before);
    expect(unwrap(history.redo())).toEqual(after);
  });

  it('restores a removed middle element at its original position', () => {
    const before = unwrap(
      parsePresentation({
        ...doc(),
        slides: [
          {
            id: slideId,
            name: 'Intro',
            elements: [
              text('txt_1', 'first'),
              createShapeElement({
                kind: 'rect',
                id: 'rect_2',
                fill: '#ffffff',
                x: 0,
                y: 0,
                width: 10,
                height: 10,
              }),
              text('txt_3', 'third'),
            ],
          },
        ],
      }),
    );
    const history = createDocumentHistory(before);

    const after = unwrap(history.execute(removeElementCommand(slideId, 'rect_2')));

    expect(after.slides[0]?.elements.map((element) => element.id)).toEqual(['txt_1', 'txt_3']);

    const undone = unwrap(history.undo());

    expect(undone.slides[0]?.elements.map((element) => element.id)).toEqual(['txt_1', 'rect_2', 'txt_3']);
    expect(undone).toEqual(before);
    expect(unwrap(history.redo())).toEqual(after);
  });

  it('restores a removed slide through undo', () => {
    const before = doc();
    const history = createDocumentHistory(before);

    const after = unwrap(history.execute(removeSlideCommand(slideId)));

    expect(after.slides).toHaveLength(0);
    expect(unwrap(history.undo())).toEqual(before);
  });

  it('supports a multi-step history in last-in-first-out order', () => {
    const before = doc();
    const history = createDocumentHistory(before);
    const secondSlide = createSlide({ id: 'sld_2', name: 'Second' });

    const withSlide = unwrap(history.execute(addSlideCommand(secondSlide)));
    const withElement = unwrap(history.execute(addElementCommand('sld_2', text('txt_9', 'Nine'))));

    expect(history.undoLabels).toEqual([
      'add text txt_9',
      'add slide "Second"',
    ]);

    const once = unwrap(history.undo());

    expect(once).toEqual(withSlide);

    const twice = unwrap(history.undo());

    expect(twice).toEqual(before);
    expect(history.canUndo).toBe(false);

    expect(unwrap(history.redo())).toEqual(withSlide);
    expect(unwrap(history.redo())).toEqual(withElement);
  });

  it('restores a removed middle slide at its original index', () => {
    const before = createPresentation({
      id: 'prs_3',
      title: 'Deck',
      slides: [
        createSlide({ id: 'sld_1', name: 'One' }),
        createSlide({ id: 'sld_2', name: 'Two' }),
        createSlide({ id: 'sld_3', name: 'Three' }),
      ],
    });
    const history = createDocumentHistory(before);
    const ids = (): readonly string[] => history.current.slides.map((slide) => slide.id);

    expect(ids()).toEqual(['sld_1', 'sld_2', 'sld_3']);

    unwrap(history.execute(removeSlideCommand('sld_2')));

    expect(ids()).toEqual(['sld_1', 'sld_3']);

    unwrap(history.undo());

    expect(ids()).toEqual(['sld_1', 'sld_2', 'sld_3']);
    expect(history.current).toEqual(before);

    unwrap(history.redo());

    expect(ids()).toEqual(['sld_1', 'sld_3']);
  });
});

describe('history failure handling', () => {
  it('leaves document and stacks untouched when a command fails', () => {
    const before = doc();
    const history = createDocumentHistory(before);
    const doomed = addElementCommand('sld_absent', text('txt_x', 'x'));

    expect(failure(history.execute(doomed)).code).toBe('slide-not-found');
    expect(history.current).toEqual(before);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });

  it('reports empty undo and redo stacks as errors instead of throwing', () => {
    const history = createDocumentHistory(doc());

    expect(failure(history.undo()).code).toBe('nothing-to-undo');
    expect(failure(history.redo()).code).toBe('nothing-to-redo');
    expect(history.current).toEqual(doc());
  });

  it('clears the redo stack once a new command executes', () => {
    const history = createDocumentHistory(doc());

    unwrap(history.execute(addElementCommand(slideId, text('txt_2', 'World'))));
    unwrap(history.undo());

    expect(history.canRedo).toBe(true);

    unwrap(history.execute(addElementCommand(slideId, text('txt_3', 'Third'))));

    expect(history.canRedo).toBe(false);
    expect(history.undoLabels).toEqual(['add text txt_3']);
  });

  it('keeps working when an inverse cannot be derived from the current state', () => {
    const history = createDocumentHistory(doc());

    // The element is already gone, so the command fails and never becomes undoable.
    unwrap(history.execute(removeElementCommand(slideId, 'txt_1')));

    const stale = removeElementCommand(slideId, 'txt_1');

    expect(failure(history.execute(stale)).code).toBe('element-not-found');
    expect(history.canUndo).toBe(true);
    expect(unwrap(history.undo()).slides[0]?.elements).toHaveLength(1);
  });
});
