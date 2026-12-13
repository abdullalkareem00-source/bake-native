import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { windowsEngine } from '@bake-native/testing/windows-engine';
import { ios, iosRun, selectedTargets } from './ios-target';

// Intl formatting with locale options (intl-format/format.e2e.ts) on every host, with
// tests/intl-format/react:
//   web      dist/web in Chromium (the reference)
//   ios      the brownfield app's React row react/intl-format on E2E_IOS_DEVICE
//   android  the same row of examples/android-brownfield on E2E_ANDROID_SERIAL
//   windows  the debug standalone exe built with the app
// Build first: node tests/e2e/intl-format/build.ts (web, and on Windows the exes); iOS and
// Android: the brownfield app (examples/ios-brownfield/build-octane.sh,
// examples/android-brownfield/make.ts). Then
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.intl-format.config.ts --target web
//   E2E_ANDROID_SERIAL=<serial> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.intl-format.config.ts --target android
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.intl-format.config.ts --target windows
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the brownfield app installed');
const winExe = process.env.BAKE_WINDOWS_EXE ?? '../../examples/windows/dist/BakeNative/bakenative-standalone.exe';

export default {
  tests: ['intl-format/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../..',
      locale: 'en-US',
      log: '.e2e/logs/intl-format-web.log',
    }),
    ios(),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
    }),
    { name: 'windows', engine: windowsEngine({ exe: winExe, tree: 'core', input: 'post' }), app: {} },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
