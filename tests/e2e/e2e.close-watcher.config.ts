import { fileURLToPath } from 'node:url';
import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { windowsEngine } from '@bake-native/testing/windows-engine';
import { ios, iosRun, selectedTargets } from './ios-target';

// CloseWatcher and close requests (close-watcher/back.e2e.ts), with tests/close-watcher/react:
//   web      dist/web in Chromium (its own CloseWatcher, the reference): Escape is the close request
//   android  the brownfield app's React row react/close-watcher on E2E_ANDROID_SERIAL: system back
//   windows  the debug brownfield host (examples/windows) on dist/windows: Escape
//   ios      the brownfield app's React row on E2E_IOS_DEVICE: the screen opens and its panel
//            closes through its own button (iOS has no system back; hardware Escape and the
//            VoiceOver escape are the close requests there)
// Build first:
//   node packages/cli/dist/bake.js build --target web --root tests/close-watcher/react
//   node packages/cli/dist/bake.js build --target windows --root tests/close-watcher/react
//   node examples/windows/windows.ts --debug --e2e --no-run
//   Android: examples/android-brownfield/make.ts; iOS: examples/ios-brownfield/build-octane.sh
// Run:
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.close-watcher.config.ts --target web
//   E2E_ANDROID_SERIAL=<serial> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.close-watcher.config.ts --target android
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.close-watcher.config.ts --target windows
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.close-watcher.config.ts --target ios
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the brownfield app installed');

const stage = '../../examples/windows/dist/BakeNative';
const windowsBundle = fileURLToPath(new URL('../close-watcher/react/dist/windows', import.meta.url));

export default {
  tests: ['close-watcher/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '../close-watcher/react/dist/web',
      log: '.e2e/logs/close-watcher-web.log',
    }),
    ios(),
    androidTarget(mobile, { name: 'android', bundleId: BUNDLES.androidBrownfield }),
    {
      name: 'windows',
      engine: windowsEngine({
        exe: process.env.BAKE_WINDOWS_APP_EXE ?? `${stage}/bakenative-app.exe`,
        tree: 'core',
        input: 'post',
        env: { BAKE_BUNDLE: windowsBundle },
      }),
      app: {},
    },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
