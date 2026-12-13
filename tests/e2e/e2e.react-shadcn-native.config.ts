import { mobile } from '@e2e-dev/mobile';
import { androidTarget, BUNDLES } from '@bake-native/testing/targets';
import type { E2EConfig } from 'e2e';
import { ios, iosRun, selectedTargets } from './ios-target';

// examples/react-shadcn (shadcn/ui Card, Button and Dialog) as the shadcn/ui row of the brownfield
// catalog app's React tab (react-shadcn/native.e2e.ts): the baked card before Hermes, adoption
// without a new view, the modal dialog and its ways to close; and the component gallery
// (react-shadcn/gallery.e2e.ts, the tests the web run has: on iOS, and its menu tests on Android). The web run of the same example is
// e2e.react-shadcn.config.ts.
//   ios      examples/ios-brownfield (Debug; examples/ios-brownfield/build-octane.sh, then build and
//            install the app on E2E_IOS_DEVICE):
//            E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.react-shadcn-native.config.ts --target ios
//   android  examples/android-brownfield (Release; the test builds and installs it with make.ts
//            unless BAKE_BROWNFIELD_SKIP_BUILD=1) on a device this machine's adb server sees:
//            E2E_ANDROID_SERIAL=<adb serial> E2E_ANDROID_DEVICE=<agent-device name, e.g. "SM A185N"> \
//              pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.react-shadcn-native.config.ts --target android
//            (a phone: agent-device selects it by name; an emulator: its serial works for both)
if (selectedTargets().includes('ios')) iosRun('select the simulator with the brownfield app installed');

export default {
  tests: ['react-shadcn/native.e2e.ts', 'react-shadcn/gallery.e2e.ts'],
  targets: [
    ios(),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
      serial: process.env.E2E_ANDROID_DEVICE,
    }),
  ],
  workers: 1,
  actionTimeout: 30000,
  assertionTimeout: 12000,
  retries: 0,
} satisfies E2EConfig;
