import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { bakeMac } from '@bake-native/testing';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { windowsEngine } from '@bake-native/testing/windows-engine';
import { ios, iosRun, selectedTargets } from './ios-target';

// event.currentTarget of input, change, scroll, focus, key and submit events
// (event-current-target/events.e2e.ts) on every host, with tests/event-current-target/react:
//   web      dist/web in Chromium (React DOM, the reference)
//   ios      the brownfield app's React row react/event-targets on E2E_IOS_DEVICE
//   android  the same row of examples/android-brownfield on E2E_ANDROID_SERIAL
//   macos    the debug parity5 host (Parity5Mac --serve) with dist/mac and a debug core; its engine
//            fills through `bake inspect` (input only: a core-side tap toggles no native control)
//   windows  the debug standalone exe built with the app, taps and keys posted
// Build first: node tests/e2e/event-current-target/build.ts; then
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.event-current-target.config.ts --target web
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the brownfield app installed');
const macExe = process.env.BAKE_INSPECT_MAC_EXE ?? '.e2e/parity5/mac-build/debug/Parity5Mac';
const winExe = process.env.BAKE_WINDOWS_EXE ?? '../../examples/windows/dist/BakeNative/bakenative-standalone.exe';
/** The row in the brownfield catalog's React tab (`<renderer>/<id>`, both hosts' test launches). */
const SCREEN = 'react/event-targets';

export default {
  tests: ['event-current-target/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../event-current-target/react/dist/web',
      log: '.e2e/logs/event-current-target-web.log',
    }),
    ios({ app: { launchArguments: ['-BakeE2EOpen', SCREEN] } }),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
      app: { launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', SCREEN] },
    }),
    {
      name: 'macos',
      // The real clock: a check is set after dispatch, and React renders it on a timer.
      engine: bakeMac({
        exe: macExe,
        driven: false,
        args: [
          '--bundle',
          '../event-current-target/react/dist/mac',
          '--size',
          '440x900',
          '--scheme',
          'light',
          '--out',
          '.e2e/event-current-target-mac',
          '--serve',
        ],
      }),
      app: {},
    },
    { name: 'windows', engine: windowsEngine({ exe: winExe, tree: 'core', input: 'post' }), app: {} },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
