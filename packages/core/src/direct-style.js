/** Marks a style object whose bindings stay on the batch path (bake.config.ts `direct.exclude`). */
export const NO_DIRECT = Symbol.for('bakenative.noDirect');

// Shared overlay metadata for single-property derived styles (`[sheetStyle, { prop: val }]`):
// maps a derived host style object to `{ base, key, val }` so Signal Engine can update only the
// changed property without re-encoding the base stylesheet entry. Lazily initialized on first write.
let overlays = null;

export function setStyleOverlay(style, overlay) {
  (overlays ??= new WeakMap()).set(style, overlay);
}

export function getStyleOverlay(style) {
  return overlays === null ? undefined : overlays.get(style);
}
