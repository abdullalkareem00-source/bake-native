import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';
import { ios, iosRun } from './ios-target';

// tests/label-activation (label-activation/*.e2e.ts): a press on a label's text switches, checks
// or picks its control. Chromium is the reference on web; iOS runs examples/ios-brownfield with the fixture
// (BAKE_APP=tests/label-activation examples/ios-brownfield/build-octane.sh, then build and install
// it on E2E_IOS_DEVICE).
//   node packages/cli/dist/bake.js build --root tests/label-activation --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.label-activation.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.label-activation.config.ts --target ios
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['label-activation/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../label-activation/dist/web',
      browser: 'chromium',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/label-activation-web.log',
    }),
    ios(),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
