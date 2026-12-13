import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';
import { ios, iosRun } from './ios-target';

// tests/heading-button (heading-button/*.e2e.ts): a button inside a heading is a button that
// assistive technology finds and presses. Chromium is the reference on web; iOS runs
// examples/ios-brownfield with the fixture (BAKE_APP=tests/heading-button
// examples/ios-brownfield/build-octane.sh, then build and install it on E2E_IOS_DEVICE).
//   node packages/cli/dist/bake.js build --root tests/heading-button --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.heading-button.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.heading-button.config.ts --target ios
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['heading-button/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../heading-button/dist/web',
      browser: 'chromium',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/heading-button-web.log',
    }),
    ios(),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
