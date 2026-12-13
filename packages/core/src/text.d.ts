/** Width in px of `text` on one line in CSS `font` (a size then a family: `16px Inter`). Throws for a font the `font` shorthand rejects. */
export function measureText(text: string, font: string): number;

/** A Canvas-2D-shaped measuring context (measuring only, nothing draws). */
export interface MeasureContext {
  /** CSS `font`; a string the `font` shorthand rejects is ignored, as Canvas does. */
  font: string;
  /** Accepted for Canvas compatibility; has no effect. */
  fontKerning: string;
  measureText(text: string): { width: number };
}

export function createMeasureContext(): MeasureContext;

/**
 * Defines `globalThis.OffscreenCanvas` on native targets as a measuring-only canvas (its
 * `getContext('2d')` is a {@link MeasureContext}; other types throw). Nothing on the web. Returns
 * a function that removes it.
 */
export function installMeasureOnlyCanvas(): () => void;
