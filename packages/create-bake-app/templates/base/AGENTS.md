# __TITLE__

This BakeNative app started from the `__STARTER__` template for __TARGET_LIST__.
`__RENDERER_PACKAGE__` renders the shared __RENDERER_NAME__ components and CSS using the browser DOM
on web and native views on phones and desktops.

## Find the code

- Read `bake.config.ts` for the current renderer and targets, then `package.json` for dependency
  versions and run scripts. [README.md](README.md) covers each target's build prerequisites.
- Start at `__APP_ENTRY__` and follow its imports to the screen you need. Shared styles live in
  `src/styles.css`. Follow [bakenative-app](.agents/skills/bakenative-app/SKILL.md) for UI work.
- Check `bake-modules.json` for installed registry modules. Each module in `native/<name>/` has
  a TypeScript contract (`<Name>.native.ts`) and platform implementations.
__HOSTS_BULLET__

## Make a change

__DESIGN_GUIDANCE__
- Keep the first render deterministic. Native hosts show a build-time snapshot before
  JavaScript starts. Read time and live data in events or effects, use stable list keys
  and avoid calling native modules during render.
- Keep platform-specific imports and code behind module-level `import.meta.env.BAKE_TARGET`
  checks so other targets can exclude them from their bundles.
- For platform APIs and native views, follow [bakenative-native](.agents/skills/bakenative-native/SKILL.md).
  Check the installed APIs and registry before writing a custom module.
- Change the spec and implementations together. Regenerate view bindings with
  `pnpm exec bake view gen <spec>`. Rebuild affected hosts after native changes.
  Never edit generated files in `.bake/` or `dist/`.

## Verify the result

Run `pnpm exec bake check --json` to check all configured targets without writing bundles.
Use `pnpm exec bake check --target <target>` to investigate a single platform.
Launch the affected targets using the scripts in `package.json`. Exercise the changed flow
and report what you saw, which targets you only built and what you couldn't run.

Find the relevant BakeNative guides in [the documentation index](https://bake-native.com/llms.txt).
