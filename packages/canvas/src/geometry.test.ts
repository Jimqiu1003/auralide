import { describe, expect, it } from 'vitest';

import {
  IDENTITY_VIEWPORT,
  boundsOfRects,
  clampScale,
  createViewport,
  hitTest,
  panBy,
  rectContainsPoint,
  rectFromPoints,
  rectsIntersect,
  screenToWorld,
  worldRectToScreen,
  worldToScreen,
  zoomAt,
} from './geometry.js';

describe('viewport transforms', () => {
  it('round-trips world → screen → world', () => {
    const viewport = createViewport(2, 30, -12);
    const world = { x: 100, y: 40 };

    expect(worldToScreen(world, viewport)).toEqual({ x: 230, y: 68 });
    expect(screenToWorld({ x: 230, y: 68 }, viewport)).toEqual(world);
  });

  it('maps a world rectangle to screen space', () => {
    expect(
      worldRectToScreen({ x: 10, y: 20, width: 100, height: 50 }, createViewport(2, 5, 5)),
    ).toEqual({ x: 25, y: 45, width: 200, height: 100 });
  });

  it('keeps the world point under the cursor fixed while zooming', () => {
    const viewport = createViewport(1, 0, 0);
    const anchor = { x: 400, y: 300 };
    const before = screenToWorld(anchor, viewport);
    const zoomed = zoomAt(viewport, anchor, 2);
    const after = screenToWorld(anchor, zoomed);

    expect(zoomed.scale).toBe(2);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);
  });

  it('clamps zoom and refuses degenerate input', () => {
    expect(clampScale(1000)).toBe(64);
    expect(clampScale(0.0001)).toBe(0.01);
    expect(zoomAt(IDENTITY_VIEWPORT, { x: 0, y: 0 }, 1e6).scale).toBe(64);
    expect(() => createViewport(0)).toThrow(RangeError);
    expect(() => zoomAt(IDENTITY_VIEWPORT, { x: 0, y: 0 }, -1)).toThrow(RangeError);
  });

  it('pans in screen space without changing scale', () => {
    const panned = panBy(createViewport(1.5, 10, 10), -10, 5);
    expect(panned).toEqual({ scale: 1.5, offsetX: 0, offsetY: 15 });
  });
});

describe('hit testing', () => {
  const rects = [
    { x: 0, y: 0, width: 100, height: 100 },
    { x: 50, y: 50, width: 100, height: 100 },
    { x: 300, y: 300, width: 20, height: 20 },
  ];

  it('returns the topmost overlapping rectangle', () => {
    expect(hitTest(rects, { x: 25, y: 25 })).toBe(0);
    expect(hitTest(rects, { x: 75, y: 75 })).toBe(1);
    expect(hitTest(rects, { x: 150, y: 150 })).toBe(1);
    expect(hitTest(rects, { x: 200, y: 200 })).toBe(-1);
  });

  it('treats edges as inside and grows the rectangle by the tolerance', () => {
    expect(hitTest(rects, { x: 100, y: 100 })).toBe(1);
    expect(hitTest(rects, { x: 299, y: 310 })).toBe(-1);
    expect(hitTest(rects, { x: 299, y: 310 }, 2)).toBe(2);
    expect(() => hitTest(rects, { x: 0, y: 0 }, -1)).toThrow(RangeError);
  });

  it('builds normalised rectangles and checks containment', () => {
    const rect = rectFromPoints({ x: 30, y: 40 }, { x: 10, y: 10 });
    expect(rect).toEqual({ x: 10, y: 10, width: 20, height: 30 });
    expect(rectContainsPoint(rect, { x: 10, y: 10 })).toBe(true);
    expect(rectContainsPoint(rect, { x: 9.9, y: 10 })).toBe(false);
  });

  it('detects overlap and computes the union bounds', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 10, y: 10, width: 10, height: 10 },
      ),
    ).toBe(true);
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 10, height: 10 },
        { x: 11, y: 11, width: 10, height: 10 },
      ),
    ).toBe(false);
    expect(boundsOfRects(rects)).toEqual({ x: 0, y: 0, width: 320, height: 320 });
    expect(boundsOfRects([])).toBeNull();
  });
});
