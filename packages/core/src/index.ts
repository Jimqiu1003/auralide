export { createId, createIdFactory } from './id.js';
export type { IdFactory } from './id.js';
export {
  ELEMENT_KINDS,
  SHAPE_KINDS,
  addElement,
  addSlide,
  createPresentation,
  createShapeElement,
  createSlide,
  createTextElement,
  elementPatchOf,
  elementSchema,
  findElement,
  findSlide,
  insertElement,
  insertSlide,
  parseElement,
  parsePresentation,
  presentationSchema,
  removeElement,
  removeSlide,
  shapeElementSchema,
  slideSchema,
  textElementSchema,
  updateElement,
} from './document.js';
export type {
  DocumentError,
  DocumentErrorCode,
  Element,
  ElementPatch,
  Presentation,
  PresentationInit,
  ShapeElement,
  ShapeElementInit,
  Slide,
  SlideInit,
  TextElement,
  TextElementInit,
} from './document.js';
export {
  DocumentHistory,
  addElementCommand,
  addSlideCommand,
  createDocumentHistory,
  insertElementCommand,
  insertSlideCommand,
  noopCommand,
  removeElementCommand,
  removeSlideCommand,
  updateElementCommand,
} from './commands.js';
export type { Command } from './commands.js';
export { isLayer, LAYERS } from './layer.js';
export type { Layer } from './layer.js';
export { err, isErr, isOk, mapResult, ok, unwrapOr } from './result.js';
export type { Result } from './result.js';
