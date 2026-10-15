/**
 * Independent QA audit suite (Agent 9). Read-only against src: this file only asserts behaviour and
 * documents defects; it never changes production code.
 *
 * Placement rationale: there is no vitest config anywhere in the repo, so vitest uses its default
 * include (`**\/*.{test,spec}.?(c|m)[jt]s?(x)`, node_modules excluded). A file inside `src/` named
 * `*.test.ts` is therefore collected without touching any config — same directory as the existing
 * `document.test.ts` / `commands.test.ts` / `result.test.ts`.
 *
 * Tests whose name starts with BUG- assert the *contractual* behaviour; a failure is the evidence
 * of the defect and is quoted in the QA report.
 */
import { describe, expect, it } from 'vitest';

import type { Presentation } from './index.js';
import {
  addSlide,
  createDocumentHistory,
  createPresentation,
  createShapeElement,
  createSlide,
  createTextElement,
  findElement,
  insertElement,
  parsePresentation,
  removeElement,
  removeElementCommand,
  removeSlideCommand,
  updateElement,
  updateElementCommand,
  addSlideCommand,
  addElementCommand,
  elementSchema,
  presentationSchema,
} from './index.js';
import { err, isErr, isOk, mapResult, ok, unwrapOr } from './result.js';

const text = (id = 'txt_a', over: Partial<Parameters<typeof createTextElement>[0]> = {}) =>
  createTextElement({ text: 'hi', x: 0, y: 0, width: 10, height: 10, id, ...over });

const slide = (id = 'sld_a', elements: ReturnType<typeof createTextElement>[] = []) =>
  createSlide({ id, name: 'S', elements });

const doc0 = () => createPresentation({ id: 'prs_a', title: 'T', slides: [slide()] });

/** Reads `text` off an element only after narrowing the discriminated union. */
const textOf = (doc: Presentation, slideId: string, elementId: string): string | undefined => {
  const element = findElement(doc, slideId, elementId);

  return element?.kind === 'text' ? element.text : undefined;
};

describe('QA: Result combinators', () => {
  it('ok/err produce the documented shape and narrow with isOk/isErr', () => {
    const good = ok(1);
    const bad = err('boom');

    expect(good).toEqual({ ok: true, value: 1 });
    expect(bad).toEqual({ ok: false, error: 'boom' });
    expect(isOk(good)).toBe(true);
    expect(isErr(good)).toBe(false);
    expect(isErr(bad)).toBe(true);
  });

  it('mapResult passes an error through by reference and maps a success', () => {
    const bad = err<string>('boom');
    let called = false;
    const mapped = mapResult(bad, () => {
      called = true;
      return 0;
    });

    expect(mapped).toBe(bad);
    expect(called).toBe(false);
    expect(mapResult(ok(2), (value) => value * 3)).toEqual({ ok: true, value: 6 });
  });

  it('unwrapOr returns the value, or the fallback on error', () => {
    expect(unwrapOr(ok(7), 0)).toBe(7);
    expect(unwrapOr(err<string>('x'), 0)).toBe(0);
  });
});

describe('QA: document immutability / reference sharing', () => {
  it('factories apply documented defaults', () => {
    expect(text().fontSize).toBe(16);
    expect(createShapeElement({ kind: 'rect', x: 1, y: 2, width: 3, height: 4, fill: '#fff', id: 'rect_a' }))
      .toEqual({ kind: 'rect', id: 'rect_a', x: 1, y: 2, width: 3, height: 4, fill: '#fff' });
    expect(createSlide().name).toBe('Slide');
    expect(createPresentation().title).toBe('Untitled');
  });

  it('createSlide copies the array (mutation of the input array cannot leak into the document)', () => {
    const input = [text()];
    const created = slide('sld_a', input);

    input.push(text('txt_b'));

    expect(created.elements).toHaveLength(1);
  });

  it('createSlide shares the *element objects* with the caller (mutation leak candidate)', () => {
    const el = text();
    const created = slide('sld_a', [el]);
    (el as { text: string }).text = 'mutated-outside';

    // If this passes, an outside holder can mutate document content through a shared reference.
    expect(created.elements[0]).not.toBe(el);
  });

  it('insertElement shares the element object with the caller (mutation leak candidate)', () => {
    const el = text('txt_c');
    const result = insertElement(doc0(), 'sld_a', el);
    expect(isOk(result)).toBe(true);
    if (!result.ok) return;
    (el as { text: string }).text = 'mutated-outside';

    expect(textOf(result.value, 'sld_a', 'txt_c')).toBe('hi');
  });

  it('updateElement leaves untouched elements referentially stable (structural sharing)', () => {
    const withTwo = insertElement(
      (() => {
        const base = insertElement(doc0(), 'sld_a', text('txt_a'));
        return base.ok ? base.value : doc0();
      })(),
      'sld_a',
      text('txt_b'),
    );
    if (!withTwo.ok) throw new Error('setup failed');

    const updated = updateElement(withTwo.value, 'sld_a', 'txt_a', { text: 'changed' });
    if (!updated.ok) throw new Error('update failed');

    expect(textOf(updated.value, 'sld_a', 'txt_a')).toBe('changed');
    expect(findElement(updated.value, 'sld_a', 'txt_b')).toBe(findElement(withTwo.value, 'sld_a', 'txt_b'));
    // the input document must not be modified
    expect(textOf(withTwo.value, 'sld_a', 'txt_a')).toBe('hi');
  });
});

describe('QA: validation boundaries', () => {
  it('parsePresentation rejects unknown keys (strictObject) with readable issues', () => {
    const parsed = parsePresentation({ ...doc0(), extra: 1 });

    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error.code).toBe('invalid-document');
    expect(parsed.error.issues?.join(' ')).toContain('extra');
  });

  it('parsePresentation round-trips a serialized document', () => {
    const doc = doc0();
    const parsed = parsePresentation(JSON.parse(JSON.stringify(doc)));

    expect(parsed).toEqual({ ok: true, value: doc });
  });

  it('parsePresentation accepts duplicate slide ids (missing document-level id uniqueness check)', () => {
    const dup = parsePresentation({
      id: 'prs_a',
      title: 'T',
      slides: [slide('sld_x'), slide('sld_x')],
    });

    // Documents with duplicate slide ids are unaddressable by id; record the actual behaviour.
    expect(dup.ok).toBe(true);
  });

  it('insertElement rejects a duplicate element id inside the same slide', () => {
    const withEl = insertElement(doc0(), 'sld_a', text('txt_a'));
    if (!withEl.ok) throw new Error('setup failed');

    const again = insertElement(withEl.value, 'sld_a', text('txt_a'));
    expect(again.ok).toBe(false);
    if (again.ok) return;
    expect(again.error.code).toBe('invalid-element');
  });

  it('removeElement distinguishes slide-not-found from element-not-found', () => {
    const noSlide = removeElement(doc0(), 'sld_missing', 'txt_a');
    const noElement = removeElement(doc0(), 'sld_a', 'txt_missing');

    expect(noSlide.ok === false && noSlide.error.code).toBe('slide-not-found');
    expect(noElement.ok === false && noElement.error.code).toBe('element-not-found');
  });

  it('updateElement rejects an out-of-range patch and keeps the document untouched', () => {
    const withEl = insertElement(doc0(), 'sld_a', text('txt_a'));
    if (!withEl.ok) throw new Error('setup failed');

    const bad = updateElement(withEl.value, 'sld_a', 'txt_a', { width: -5 });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    expect(bad.error.code).toBe('invalid-element');
    expect(bad.error.issues?.join(' ')).toContain('width');
  });

  it('BUG-1 addSlide reports a malformed slide as invalid-element instead of a document-level code', () => {
    const bad = addSlide(doc0(), { id: 'sld_b', name: '', elements: [] });

    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    // A slide is not an element: 'invalid-element' is a copy/paste code for a slide-shaped failure.
    expect(bad.error.code).toBe('invalid-document');
  });

  it('BUG-2 updateElement lets a runtime patch rewrite the element id', () => {
    const withEl = insertElement(doc0(), 'sld_a', text('txt_a'));
    if (!withEl.ok) throw new Error('setup failed');

    // TypeScript forbids `id` in ElementPatch, but patches arrive from JSON/agent payloads at runtime.
    const patched = updateElement(withEl.value, 'sld_a', 'txt_a', { id: 'txt_hijacked' } as never);
    if (!patched.ok) throw new Error(`unexpected rejection: ${JSON.stringify(patched.error)}`);

    expect(findElement(patched.value, 'sld_a', 'txt_a')?.id).toBe('txt_a');
  });

  it('factories throw on invalid input while operations return Result (README: "none throws")', () => {
    let threw: unknown;
    try {
      createTextElement({ text: 'x', x: 0, y: 0, width: -1, height: 1, id: 'txt_z' });
    } catch (error) {
      threw = error;
    }

    // Recorded behaviour: factories are schema-validating parsers and do throw.
    expect(threw).toBeDefined();
    expect(elementSchema.safeParse({ kind: 'text', id: 'txt_z', x: 0, y: 0, width: -1, height: 1, text: 'x', fontSize: 1 }).success).toBe(false);
    expect(presentationSchema.safeParse(doc0()).success).toBe(true);
  });
});

describe('QA: commands and history', () => {
  it('undo/redo on an empty history return the documented errors instead of throwing', () => {
    const history = createDocumentHistory(doc0());

    const undo = history.undo();
    const redo = history.redo();

    expect(undo.ok === false && undo.error.code).toBe('nothing-to-undo');
    expect(redo.ok === false && redo.error.code).toBe('nothing-to-redo');
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
  });

  it('a failed command leaves document and stacks untouched, a new command clears redo', () => {
    const history = createDocumentHistory(doc0());
    expect(history.execute(addSlideCommand(slide('sld_b'))).ok).toBe(true);

    const failing = history.execute(addSlideCommand(slide('sld_b')));
    expect(failing.ok).toBe(false);
    if (failing.ok) return;
    expect(failing.error.code).toBe('invalid-document');
    expect(history.current.slides.map((s) => s.id)).toEqual(['sld_a', 'sld_b']);
    expect(history.undoLabels.length).toBe(1);

    expect(history.undo().ok).toBe(true);
    expect(history.canRedo).toBe(true);

    expect(history.execute(addSlideCommand(slide('sld_c'))).ok).toBe(true);
    expect(history.canRedo).toBe(false);
    expect(history.current.slides.map((s) => s.id)).toEqual(['sld_a', 'sld_c']);
  });

  it('undoing a removeElement restores the element at its original index', () => {
    const withA = insertElement(doc0(), 'sld_a', text('txt_a'));
    if (!withA.ok) throw new Error('setup failed');
    const withB = insertElement(withA.value, 'sld_a', text('txt_b'));
    if (!withB.ok) throw new Error('setup failed');
    const withC = insertElement(withB.value, 'sld_a', text('txt_c'));
    if (!withC.ok) throw new Error('setup failed');
    const doc = withC.value;

    const history = createDocumentHistory(doc);
    const ids = () => history.current.slides[0]?.elements.map((e) => e.id) ?? [];
    expect(ids()).toEqual(['txt_a', 'txt_b', 'txt_c']);

    expect(history.execute(removeElementCommand('sld_a', 'txt_b')).ok).toBe(true);
    expect(ids()).toEqual(['txt_a', 'txt_c']);

    expect(history.undo().ok).toBe(true);
    expect(ids()).toEqual(['txt_a', 'txt_b', 'txt_c']);
  });

  it('BUG-3 undoing a slide removal re-appends the slide at the end instead of its original index', () => {
    const doc = createPresentation({
      id: 'prs_a',
      title: 'T',
      slides: [slide('sld_1'), slide('sld_2'), slide('sld_3')],
    });
    const history = createDocumentHistory(doc);

    expect(history.execute(removeSlideCommand('sld_2')).ok).toBe(true);
    expect(history.current.slides.map((s) => s.id)).toEqual(['sld_1', 'sld_3']);

    expect(history.undo().ok).toBe(true);
    // README: "round trips exact: undoing removeElement re-inserts the element at its original index".
    expect(history.current.slides.map((s) => s.id)).toEqual(['sld_1', 'sld_2', 'sld_3']);
  });

  it('undoing an updateElement restores the previous values exactly', () => {
    const base = insertElement(doc0(), 'sld_a', text('txt_a'));
    if (!base.ok) throw new Error('setup failed');

    const history = createDocumentHistory(base.value);
    expect(history.execute(updateElementCommand('sld_a', 'txt_a', { text: 'v2', x: 42 })).ok).toBe(true);
    expect(findElement(history.current, 'sld_a', 'txt_a')).toMatchObject({ text: 'v2', x: 42 });

    expect(history.undo().ok).toBe(true);
    expect(findElement(history.current, 'sld_a', 'txt_a')).toMatchObject({ text: 'hi', x: 0 });

    expect(history.redo().ok).toBe(true);
    expect(findElement(history.current, 'sld_a', 'txt_a')).toMatchObject({ text: 'v2', x: 42 });
  });

  it('addElementCommand + undo + redo restores the same element id', () => {
    const history = createDocumentHistory(doc0());
    expect(history.execute(addElementCommand('sld_a', text('txt_d'))).ok).toBe(true);
    expect(history.current.slides[0]?.elements.map((e) => e.id)).toEqual(['txt_d']);
    expect(history.undo().ok).toBe(true);
    expect(history.current.slides[0]?.elements).toEqual([]);
    expect(history.redo().ok).toBe(true);
    expect(history.current.slides[0]?.elements.map((e) => e.id)).toEqual(['txt_d']);
  });
});

describe('QA: layer dependency direction', () => {
  it('core sources import nothing from another @auralide package', () => {
    // Raw sources through Vite's glob: the audit keeps working without adding Node types to a
    // package that must stay free of Node APIs.
    const sources = (
      import.meta as unknown as {
        glob: (
          pattern: string,
          options: { eager: true; query: string; import: string },
        ) => Record<string, string>;
      }
    ).glob('./*.ts', { eager: true, query: '?raw', import: 'default' });
    const files = Object.keys(sources).filter((name) => !name.includes('.test.'));
    const offenders = files.filter((name) => /from\s+'@auralide\//.test(sources[name] ?? ''));

    expect(files.length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
