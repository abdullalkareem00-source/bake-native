import { fileURLToPath } from 'node:url';
import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, webTarget } from '@bake-native/testing/targets';
import { windowsEngine } from '@bake-native/testing/windows-engine';
import { ios, iosRun } from './ios-target';

// User flows on examples/shadcn, the same steps on web (Chromium, the reference) and iOS
// (examples/ios-brownfield bundling shadcn: BAKE_APP=examples/shadcn
// examples/ios-brownfield/build-octane.sh, then install; E2E_IOS_DEVICE = a booted simulator).
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.shadcn.config.ts [--target web|ios]
// Android (the PC lane, where Android builds): examples/android with shadcn (the test installs
// android-app/build.ts's APK; BAKE_ANDROID_APP_SKIP_BUILD=1 reuses it), on E2E_ANDROID_SERIAL:
//   E2E_ANDROID_SERIAL=<serial> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.shadcn.config.ts --target android
//   A phone also needs its agent-device name (E2E_ANDROID_DEVICE, e.g. 'SM A185N'), and a session of its
//   own while another run holds e2e-android-0 (E2E_ANDROID_SESSION).
// Windows (the PC lane): the debug standalone exe on the shadcn bundle (BAKE_BUNDLE), through our
// engine server as in e2e.windows.config.ts, in the logged-on desktop session:
//   node examples/windows/windows.ts --debug --e2e --no-run
//   (cd examples/shadcn && bake build --target windows --bake)
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.shadcn.config.ts --target windows
// Build the web app first: (cd examples/shadcn && node tailwind.ts && bake build --target web).
const shadcnWindows = fileURLToPath(new URL('../../examples/shadcn/dist/windows', import.meta.url));
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}
export default {
  tests: ['shadcn/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../../examples/shadcn/dist/web',
      browser: 'chromium',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/shadcn-web.log',
    }),
    ios(),
    // Only with a device named: the other legs run without one.
    ...(process.env.E2E_ANDROID_SERIAL || process.env.E2E_ANDROID_DEVICE
      ? [
          androidTarget(mobile, {
            name: 'android',
            bundleId: 'com.bakenative.example',
            session: process.env.E2E_ANDROID_SESSION,
          }),
        ]
      : []),
    {
      name: 'windows',
      engine: windowsEngine({
        exe: '../../examples/windows/dist/BakeNative/bakenative-standalone.exe',
        tree: 'core',
        input: 'post',
        env: { BAKE_BUNDLE: shadcnWindows },
      }),
      app: {},
    },
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
