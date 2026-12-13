import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

// tests/field-focus-value (field-focus-value/*.e2e.ts): a text field focused as it opens takes the
// focus and shows its value.
//   web      dist/web in Chromium, the reference
//   ios      examples/ios-brownfield with the fixture (BAKE_APP=tests/field-focus-value
//            examples/ios-brownfield/build-octane.sh, then build and install it on E2E_IOS_DEVICE)
//   android  the Brownfield app's Octane row octane/field-focus-value on E2E_ANDROID_SERIAL
//            (examples/android-brownfield/make.ts)
//   node packages/cli/dist/bake.js build --root tests/field-focus-value --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.field-focus-value.config.ts --target web|ios|android
const only = selectedTargets();
if (process.argv.includes('run') && (!only.length || only.includes('ios'))) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['field-focus-value/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../field-focus-value/dist/web',
      browser: 'chromium',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/field-focus-value-web.log',
    }),
    ios(),
    androidTarget(mobile, { name: 'android', bundleId: BUNDLES.androidBrownfield }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
