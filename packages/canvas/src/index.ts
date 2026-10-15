import type { Layer } from '@auralide/core';

/**
 * Layer declaration used by architecture tooling and boundary checks.
 *
 * The P1 module behind this boundary is the pure viewport/hit-testing geometry:
 * pan, zoom and selection math with no DOM or rendering-framework coupling.
 */
export const layer: Layer = 'canvas';

export {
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
export type { Point, Rect, Viewport } from './geometry.js';
