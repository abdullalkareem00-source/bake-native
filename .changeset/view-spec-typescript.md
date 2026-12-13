---
"@bake-native/core": minor
---

A native view's spec is a TypeScript file, `<Name>.native.ts`, like a module's: an interface that extends `NativeView` (optional fields are props, `onX(event): void` events, `Promise` methods commands; `@role`, `@size`, `@default`, `@throttle` in JSDoc). A `<Name>.view.json` still works and gives the same view and signature; @bake-native/core's own Video spec is now TypeScript.
