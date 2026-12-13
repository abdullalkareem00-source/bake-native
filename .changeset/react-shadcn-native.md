---
"@bake-native/core": minor
"@bake-native/react": minor
---

Run shadcn/ui's React Card, Button and Dialog on iOS and Android as the shadcn CLI writes them. `bake build` lowers Tailwind v4 output for native targets (cascade layers, `@property`, `oklch()` and `color-mix()`, `@supports`). List generated CSS a native target may leave out under `css.webOnly` in `bake.config.ts`. The build prints what each target left out.

React checks props spread onto an element, an element type chosen at run time and `cloneElement` when the element is created. A failing element on the first screen is a build error with its source location. Radix's portal, focus scope, dismissable layer, presence and scroll lock run on native. A modal dialog closes on the accessibility escape on iOS and on Back on Android. React writes a boolean on an `aria-` or `data-` attribute as its text, as react-dom does, so `[aria-expanded="true"]` matches and `false` is a value, not a missing attribute.

When a stylesheet uses cascade layers, the control baseline is the first layer on every target, so utilities override it on the web as they do on native.
