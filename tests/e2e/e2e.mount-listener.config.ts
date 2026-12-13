import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

// A ref listener added in a mount effect (mount-listener/listener.e2e.ts), with
// tests/mount-listener/react:
//   web      dist/web in Chromium (React DOM, the reference)
//   ios      the brownfield app's React row react/mount-listener on E2E_IOS_DEVICE (its first
//            screen baked; the test opens it fresh and again from the frame cache)
//   android  the same row of examples/android-brownfield on E2E_ANDROID_SERIAL
// Build first:
//   node packages/cli/dist/bake.js build --target web --root tests/mount-listener/react
//   iOS: examples/ios-brownfield/build-octane.sh, then build and install the app
//   Android: examples/android-brownfield/make.ts
// Run:
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.mount-listener.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.mount-listener.config.ts --target ios
//   E2E_ANDROID_SERIAL=<serial> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.mount-listener.config.ts --target android
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the brownfield app installed');

export default {
  tests: ['mount-listener/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../mount-listener/react/dist/web',
      log: '.e2e/logs/mount-listener-web.log',
    }),
    ios(),
    androidTarget(mobile, { name: 'android', bundleId: BUNDLES.androidBrownfield }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
