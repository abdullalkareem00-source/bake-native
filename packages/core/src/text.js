// Text measurement for layout libraries (Pretext and the like): the width of a string on one line
// in a CSS `font`, from the same text system that lays out and draws the app's text.
//
//   import { measureText, createMeasureContext, installMeasureOnlyCanvas } from '@bake-native/core';
//   measureText('Hello', '600 15px system-ui');          // px, synchronous
//   const ctx = createMeasureContext();                   // { font, measureText(text) → { width } }
//   installMeasureOnlyCanvas();                           // OffscreenCanvas for libraries that ask for one
//
// Native: `__bakeMeasureText(font, text)`, a JSI function of the core (bake-runtime text_measure.rs)
// over the installed text backend (CoreText on Apple), so a line a library builds from these widths
// is the line the app draws for the same text in a `white-space: pre` element. Web: Canvas 2D
// measureText, which is what the browser draws with.
//
// Measuring only. There is no canvas on native targets: `installMeasureOnlyCanvas` gives an
// `OffscreenCanvas` whose `getContext('2d')` has `font`, `fontKerning` (no effect) and
// `measureText`, and nothing that draws; any other context type throws. Measure in effects and
// handlers, not in render: the build-time snapshot bake has no text system and throws.

const WEB = import.meta.env?.BAKE_TARGET === 'web';

function error(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

let webContext = null;
function webMeasure(text, font) {
  if (!webContext) {
    if (typeof OffscreenCanvas !== 'undefined') webContext = new OffscreenCanvas(1, 1).getContext('2d');
    else if (typeof document !== 'undefined') webContext = document.createElement('canvas').getContext('2d');
    if (!webContext) throw error('measureText needs Canvas 2D on the web', 'E_UNAVAILABLE');
  }
  if (webContext.font !== font) webContext.font = font;
  return webContext.measureText(text).width;
}

function nativeMeasure(text, font) {
  const measure = globalThis.__bakeMeasureText;
  if (typeof measure !== 'function') {
    throw error(
      'measureText is not available in this runtime (a host whose core predates @bake-native/core, or a tool without one)',
      'E_UNAVAILABLE',
    );
  }
  return measure(font, text);
}

/** Width in px of `text` on one line in CSS `font` (a size then a family: `16px Inter`). Throws for a font the `font` shorthand rejects. */
export function measureText(text, font) {
  return WEB ? webMeasure(String(text), String(font)) : nativeMeasure(String(text), String(font));
}

/**
 * A Canvas-2D-shaped measuring context: `font` (a string the `font` shorthand rejects is ignored
 * and the old font kept, as Canvas does) and `measureText(text)` → `{ width }`.
 */
export function createMeasureContext() {
  let font = '10px sans-serif';
  return {
    get font() {
      return font;
    },
    set font(value) {
      const next = String(value);
      try {
        measureText('', next);
        font = next;
      } catch (e) {
        if (e?.code === 'E_UNAVAILABLE') throw e;
      }
    },
    fontKerning: 'auto',
    measureText(text) {
      return { width: measureText(text, font) };
    },
  };
}

/**
 * Defines `globalThis.OffscreenCanvas` on native targets as a measuring-only canvas, for libraries
 * that create their own Canvas context to measure text (Pretext). Nothing on the web, or where an
 * OffscreenCanvas exists. Returns a function that removes it again.
 */
export function installMeasureOnlyCanvas() {
  if (WEB || typeof globalThis.OffscreenCanvas !== 'undefined') return () => {};
  class MeasureOnlyCanvas {
    constructor(width = 0, height = 0) {
      this.width = width;
      this.height = height;
    }
    getContext(type) {
      if (type !== '2d') {
        throw error(
          `OffscreenCanvas.getContext('${type}') is not supported on native targets: @bake-native/core measures text only`,
          'E_UNSUPPORTED',
        );
      }
      return createMeasureContext();
    }
  }
  globalThis.OffscreenCanvas = MeasureOnlyCanvas;
  return () => {
    if (globalThis.OffscreenCanvas === MeasureOnlyCanvas) delete globalThis.OffscreenCanvas;
  };
}
