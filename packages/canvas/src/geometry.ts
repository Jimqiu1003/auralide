/**
 * Pure canvas geometry: viewport (pan/zoom) transforms and hit testing.
 *
 * No DOM, no rendering framework — the same math serves the DOM overlay, the
 * exporter and unit tests. Screen coordinates are CSS pixels relative to the
 * canvas element; world coordinates are document coordinates.
 */

/** A point in either world or screen space. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Axis-aligned rectangle in world space. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Pan/zoom state of the canvas view. */
export interface Viewport {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/** Identity view: 1:1, no pan. */
export const IDENTITY_VIEWPORT: Viewport = { scale: 1, offsetX: 0, offsetY: 0 };

const MIN_SCALE = 0.01;
const MAX_SCALE = 64;

function assertPositiveScale(scale: number): void {
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new RangeError(`viewport scale must be a positive finite number, received ${scale}`);
  }
}

/** Clamp a scale factor into the supported zoom range. */
export function clampScale(scale: number, min = MIN_SCALE, max = MAX_SCALE): number {
  if (!Number.isFinite(scale)) {
    throw new RangeError(`scale must be finite, received ${scale}`);
  }
  if (min <= 0 || max < min) {
    throw new RangeError(`invalid scale range [${min}, ${max}]`);
  }
  return Math.min(max, Math.max(min, scale));
}

/** Create a validated viewport. */
export function createViewport(scale = 1, offsetX = 0, offsetY = 0): Viewport {
  assertPositiveScale(scale);
  if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) {
    throw new RangeError('viewport offsets must be finite');
  }
  return { scale, offsetX, offsetY };
}

/** World → screen: `screen = world * scale + offset`. */
export function worldToScreen(point: Point, viewport: Viewport): Point {
  return {
    x: point.x * viewport.scale + viewport.offsetX,
    y: point.y * viewport.scale + viewport.offsetY,
  };
}

/** Screen → world: the exact inverse of {@link worldToScreen}. */
export function screenToWorld(point: Point, viewport: Viewport): Point {
  assertPositiveScale(viewport.scale);
  return {
    x: (point.x - viewport.offsetX) / viewport.scale,
    y: (point.y - viewport.offsetY) / viewport.scale,
  };
}

/** Pan by a screen-space delta. */
export function panBy(viewport: Viewport, deltaX: number, deltaY: number): Viewport {
  return createViewport(viewport.scale, viewport.offsetX + deltaX, viewport.offsetY + deltaY);
}

/**
 * Zoom by `factor` while keeping the world point under `screenAnchor` fixed on
 * screen — the anchor stays under the cursor.
 */
export function zoomAt(
  viewport: Viewport,
  screenAnchor: Point,
  factor: number,
  options: { readonly minScale?: number; readonly maxScale?: number } = {},
): Viewport {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new RangeError(`zoom factor must be a positive finite number, received ${factor}`);
  }
  const world = screenToWorld(screenAnchor, viewport);
  const scale = clampScale(
    viewport.scale * factor,
    options.minScale ?? MIN_SCALE,
    options.maxScale ?? MAX_SCALE,
  );
  return createViewport(scale, screenAnchor.x - world.x * scale, screenAnchor.y - world.y * scale);
}

/** Normalised rectangle spanning two corners. */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/** Rectangle mapped through the viewport, ready for screen-space drawing. */
export function worldRectToScreen(rect: Rect, viewport: Viewport): Rect {
  const topLeft = worldToScreen({ x: rect.x, y: rect.y }, viewport);
  return {
    x: topLeft.x,
    y: topLeft.y,
    width: rect.width * viewport.scale,
    height: rect.height * viewport.scale,
  };
}

/** True when the point lies inside the rectangle (edges inclusive). */
export function rectContainsPoint(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

/** True when two rectangles overlap (touching edges count). */
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  );
}

/**
 * Index of the topmost rectangle containing the world-space point, or `-1`.
 * Later entries are drawn on top, so the array is searched back to front.
 */
export function hitTest(rects: readonly Rect[], point: Point, tolerance = 0): number {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError(`tolerance must be a non-negative finite number, received ${tolerance}`);
  }
  for (let index = rects.length - 1; index >= 0; index -= 1) {
    const rect = rects[index];
    if (rect === undefined) {
      continue;
    }
    const padded: Rect = {
      x: rect.x - tolerance,
      y: rect.y - tolerance,
      width: rect.width + tolerance * 2,
      height: rect.height + tolerance * 2,
    };
    if (rectContainsPoint(padded, point)) {
      return index;
    }
  }
  return -1;
}

/** Smallest rectangle containing every input rectangle, or `null` when empty. */
export function boundsOfRects(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) {
    return null;
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const rect of rects) {
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.width);
    maxY = Math.max(maxY, rect.y + rect.height);
  }

  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
