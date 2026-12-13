# App verification

From the repository root, run `pnpm install` to build the CLI. Install Chromium with
`pnpm --filter @bake-native/e2e-tests exec playwright install chromium`, then run `pnpm test:verify`.
The regression fixtures check the E2E report, accessibility and text overflow findings,
Chromium parity, and cleanup when a prerequisite fails.

To capture a local fixture with its own E2E config, run:

```sh
node tools/verify-app.ts --root <fixture> --target web --strict --json
```

The fixture uses `BAKE_VERIFY_BUNDLES` to find the freshly built bundles. Name its E2E targets
`web`, `macos`, and `ios` as needed. For macOS or iOS, add `bake.verify.ts` to the fixture.
The default exported function receives `{ target, size, width, height, bundle }`. Open a debug
host for that bundle and return `{ pid, close }` once its inspect endpoint is ready. Return the
simulator UDID as `device` for iOS. If your hook uses a separate inspect directory, return it in
`env.BAKE_INSPECT_DIR`. The hook releases its app and simulator resources in `close()`.

Reports and captures go under `.bake/verify/` in the fixture. Exit 1 reports findings in strict
mode. Exit 2 reports a build, test setup, or capture error.
