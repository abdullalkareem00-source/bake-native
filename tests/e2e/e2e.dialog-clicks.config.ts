import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { bakeMac } from '@bake-native/testing';
import { webTarget } from '@bake-native/testing/targets';

// Clicks in an open alert dialog centered by a CSS transform, as shadcn/ui draws it
// (dialog-clicks/clicks.e2e.ts), with tests/dialog-clicks:
//   web    dist/web in Chromium (React DOM, the reference)
//   macos  the debug parity5 host (Parity5Mac --serve) with dist/mac and a debug core; each tap
//          is a click the host delivers in its own process as AppKit would (`input: 'host'`: the
//          hit test of its views and their mouse handling), not a core-side click
// Build first: node tests/e2e/dialog-clicks/build.ts; then
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.dialog-clicks.config.ts --target macos
const macExe = process.env.BAKE_INSPECT_MAC_EXE ?? '.e2e/parity5/mac-build/debug/Parity5Mac';

export default {
  tests: ['dialog-clicks/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../dialog-clicks/dist/web',
      viewport: { width: 440, height: 700 },
      log: '.e2e/logs/dialog-clicks-web.log',
    }),
    {
      name: 'macos',
      // The real clock: React renders a click's update on a timer.
      engine: bakeMac({
        exe: macExe,
        driven: false,
        input: 'host',
        args: [
          '--bundle',
          '../dialog-clicks/dist/mac',
          '--size',
          '440x700',
          '--scheme',
          'light',
          '--out',
          '.e2e/dialog-clicks-mac',
          '--serve',
        ],
      }),
      app: {},
    },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
