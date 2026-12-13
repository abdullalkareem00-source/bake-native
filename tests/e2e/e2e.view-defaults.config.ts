import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

// React View and Text against class rules (tests/view-defaults/app, view-defaults/*.e2e.ts): a
// class wins over the primitives' defaults, as on a div or span, and aria-hidden on a View takes
// its subtree out of the accessibility tree.
//   web      dist/web in Chromium, the reference
//   ios      the Brownfield app's React row react/view-defaults on E2E_IOS_DEVICE
//   android  the same row of examples/android-brownfield on E2E_ANDROID_SERIAL
// The native hosts also compare the same app with Chromium node by node in parity5 (variant
// react-view-defaults) and their platform a11y trees in parity5/a11y-hosts.ts.
//   node packages/cli/dist/bake.js build --root tests/view-defaults/app --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.view-defaults.config.ts --target web|ios|android
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the Brownfield app installed');
/** The row in the Brownfield catalog's React tab (`<renderer>/<id>`, both hosts' test launches). */
const SCREEN = 'react/view-defaults';

export default {
  tests: ['view-defaults/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../view-defaults/app/dist/web',
      log: '.e2e/logs/view-defaults-web.log',
    }),
    ios({ app: { launchArguments: ['-BakeE2EOpen', SCREEN] } }),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
      app: { launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', SCREEN] },
    }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
