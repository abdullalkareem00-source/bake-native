import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';
import { ios, iosRun } from './ios-target';

// tests/safe-area's "Read insets" (safe-area-js/*.e2e.ts): the safe-area insets read in JS from
// custom properties (`--safe-top: env(safe-area-inset-top)` on :root, getComputedStyle(ref)
// .getPropertyValue) equal the padding CSS computes from the same env() values. Chromium is the
// reference on web (every inset 0); iOS opens the edge-to-edge `safe-area` row of
// examples/ios-brownfield, under the status bar and above the home indicator.
//   node packages/cli/dist/bake.js build --root tests/safe-area --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.safe-area-js.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.safe-area-js.config.ts --target ios
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['safe-area-js/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../safe-area/dist/web',
      browser: 'chromium',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/safe-area-js-web.log',
    }),
    ios(),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
