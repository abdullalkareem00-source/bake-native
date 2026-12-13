---
"@bake-native/core": patch
---

The AOT fast-path check (`bake build`, `bake aot`) has two more rules. `aot-template-program` warns about a `@for` row that cannot mount as one template program run and falls back to one `mount-template` per row or plain create / insert: a fragment root, `@if` / `@switch` / `@for` or a component inside the row, a `ref`, two handlers of one event type on a node, a handler that can be `undefined`, a component row that leaves an event prop unset, a text hole that can be non-text. `aot-static-style` warns about a `class` built from data and about `style` objects with computed keys or spreads (or style text assembled at runtime). `bake build --strict-aot` (or `"bakenative": { "strictAot": true }` in `package.json`) makes every finding an error: the build fails before it writes a target; `bake aot --strict-aot` exits 1.

`aot-signals` warns about a signal read during render whose value only reaches text or host props (bind the handle, or a module-level `derived$`, instead: one node updates and no component renders), a signal created during render, and a handle passed as an event handler.
