import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

// React onChange of a text field and a textarea on each keystroke (text-onchange/react.e2e.ts),
// with tests/text-onchange/react (e2e.text-onchange-octane.config.ts runs the Octane version):
//   web      dist/web in Chromium (React DOM, the reference)
//   ios      the brownfield app's React row react/text-onchange on E2E_IOS_DEVICE
//   android  the same row of examples/android-brownfield on E2E_ANDROID_SERIAL
// Build first: node tests/e2e/text-onchange/build.ts; then
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.text-onchange.config.ts --target web
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the brownfield app installed');
/** The row in the brownfield catalog's React tab (`<renderer>/<id>`, both hosts' test launches). */
const SCREEN = 'react/text-onchange';

export default {
  tests: ['text-onchange/react.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../text-onchange/react/dist/web',
      log: '.e2e/logs/text-onchange-web.log',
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
