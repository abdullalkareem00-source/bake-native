# Pretext 1.0.0 (vendored)

`dist/` of [`@chenglou/pretext@1.0.0`](https://www.npmjs.com/package/@chenglou/pretext)
([github.com/chenglou/pretext](https://github.com/chenglou/pretext)), MIT, copyright Pretext
contributors (see `LICENSE`). Vendored so the example adds no dependency to the workspace.

Changes from the published files:

- `rich-inline.js` and the `.d.ts` / source map files are left out (the demos do not use them).
- `measurement.js`: six `// bake-allow <id>` comments above the lines the native fail-closed check
  reports (`navigator.platform` in the WebKit profile, the emoji correction that reads a DOM
  span). Both run only where `navigator` or `document` exist, which they do not on native
  targets. No code changed.
