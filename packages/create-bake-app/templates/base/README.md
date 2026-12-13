# __TITLE__

A [BakeNative](https://bake-native.com) app: __TEMPLATE_SUMMARY__, built with __RENDERER_NAME__ (`__APP_ENTRY__`) for __TARGET_NAMES__ (`bake.config.ts`).

__BAKENATIVE_NOTE__

__HOSTS_NOTE__

__SCREENS_NOTE__

## Build

```sh
pnpm install
```

`bake.config.ts` lists the targets the app ships on. `bake build`, `bake check` and `bake dev` use
them when `--target` is not given, and refuse a target that is not listed. Add one there (and
its host folder, from `pnpm create bake-app`) to ship on another platform. Run
`pnpm exec bake check --target <target>` to check a target without writing a bundle.

Use the build command for your target. For native build tools and host requirements, see the
[installation guide](https://bake-native.com/docs/installation).

| Target | Command | Then |
| --- | --- | --- |
__TARGET_ROWS__

`bake build` automatically writes the first-screen snapshot (`frame.baked`): the native hosts show it before any
JavaScript runs.

Render the first screen from deterministic props and state. Read live values such as the clock
or native data in event handlers or effects. A native build must produce a valid first frame.

## Layout

```text
bake.config.ts      the targets the app ships on
__APP_ENTRY__        __TEMPLATE_ENTRY_DESC__
src/styles.css      the stylesheet every target uses
__TEMPLATE_LAYOUT__
__HOST_LAYOUT__
```
