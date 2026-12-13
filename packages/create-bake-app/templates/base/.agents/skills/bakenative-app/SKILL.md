---
name: bakenative-app
description: Implement and verify user flows in a BakeNative app across the targets in bake.config.ts. Use for screens, navigation, state, styling and first-frame failures.
---

# Build a working app

Read `AGENTS.md`, `bake.config.ts` and the scripts in `package.json`. This starter uses
__RENDERER_NAME__ in `__APP_ENTRY__` and `src/styles.css`. Follow the current config if it has changed.
Find the relevant guides via https://bake-native.com/llms.txt.

1. Identify what the user should be able to do and the visible outcome of each flow. Replace
   starter content with working screens. Connect actions, navigation and data. Handle empty,
   loading, error and retry states where they can occur. Verify persistence after relaunch when required.
2. Share components, state and responsive CSS across targets. Use the installed renderer's
   primitives and supported markup. Keep platform-specific APIs behind small adapters.
   Render the first frame from stable data. Read time, storage and device state in events or
   effects so the baked tree and initial render agree.
3. When a flow needs a platform capability, follow the [native skill](../bakenative-native/SKILL.md)
   and connect its result to the UI. Continue through the rest of the flow.
4. Run the project's tests and `pnpm exec bake check --json` for the configured targets.
   Fix reported problems and rerun. Keep the configured targets and checks intact.
5. Build and launch each available target using the commands in the app README. Exercise
   the main actions and a relevant failure or recovery path. Compare the observed results
   with the intended outcomes. Fix failures and repeat. Report the run commands, what you
   observed, what only built and any specific prerequisites blocking other targets.
