---
"@bake-native/core": minor
---

`bake build --bake` now fails when the first render reads a value a baked first screen cannot know, and names the value and its file, line and column. Refused values are `Date.now()`, `new Date()`, `performance.now()`, `Math.random()`, `crypto`, Intl formatting, `host.props` and native module members. The error names two fixes. The first is to give such a value a default in the code that reads it:

- root component parameter defaults for the host's props;
- `@pending` for async data;
- a state's initial value set from an effect for time, randomness and native reads.

The second is to set `bake: false` in `bake.config.ts`: that app has no baked first screen, and its first render gets the host's props.

On native targets, a baked app's root component first render now receives no props, so it uses those defaults. The host's initial props follow right after the first commit as an update. Debug-featured cores report a first commit that differs from the first screen it took over as an error, `first-screen-mismatch`.
