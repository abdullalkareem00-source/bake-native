---
'@bake-native/core': minor
---

Native builds check CSS again. `bake build` had stopped running the native CSS check (`bake-css-lint`) unless `BAKE_CSS_LINT` named a binary, so CSS that native targets cannot draw (for example `display: table` or `:has()`) reached them and was dropped without an error. The check now always runs: the linter comes from `BAKE_CSS_LINT`, the toolchain package, or a `cargo build` in a source checkout, and the build fails when none is available. Apps whose stylesheets use unsupported CSS now get build errors that name the rule and what to use instead; list web-only CSS under `css.webOnly` in `bake.config.ts`.

Two features are now supported on native targets:

- `width` and `height` accept `min-content`, `max-content` and `fit-content` (laid out as in Chromium). `stretch`, and these keywords on `min-*` / `max-*` sizes and `flex-basis`, are still build errors.
- `transform-origin` (one or two position values and an optional z length, keywords, lengths and percentages, also through `var()`) is applied by every native host. Viewport units and the four-value edge-offset form are build errors.
