/**
 * Whether the adapter checks props and styles as it renders (primitives.js, style.js).
 *
 * It does while the build renders the first screen (`bake build`, `bake check`: bake-frame sets
 * `__bakeBaking`, the layout preview `__bakeBakePreview`), in a `bake dev` bundle (`__BAKE_DEV__`)
 * and wherever no build defined the flag (unit tests, another bundler). There an unsupported prop
 * or style throws, with what to write instead.
 *
 * A release bundle on a device does not: a prop or style property a view does not have is left
 * out, a value of the wrong type is left out, and any other value goes to the style engine, which
 * ignores a declaration it cannot read, as CSS does. `bake build` has checked the names and the
 * literal values in the source before (compiler.ts), in release as in dev.
 */
export const checked =
  typeof __BAKE_DEV__ === 'undefined' ||
  __BAKE_DEV__ ||
  globalThis.__bakeBaking === true ||
  globalThis.__bakeBakePreview === true;
