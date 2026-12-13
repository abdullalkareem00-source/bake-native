import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { web } from '@e2e-dev/web';
import { androidTarget, BUNDLES, webTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

// The React example ports in use (react-ports/*.e2e.ts): handlers that read event.currentTarget
// (the pretext chat's scroll, the UI SDK filter, the Norrow search) keep the screen working.
//   web      the ports' dist/web under one root (react-ports/build.ts), Chromium (React DOM)
//   ios      the Brownfield app's React rows on E2E_IOS_DEVICE (each test opens its row)
//   android  the same rows of examples/android-brownfield on E2E_ANDROID_SERIAL
// Build first: node tests/e2e/react-ports/build.ts; then
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.react-ports.config.ts --target web|ios|android
if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with the Brownfield app installed');

export default {
  tests: ['react-ports/*.e2e.ts'],
  targets: [
    webTarget(web, {
      name: 'web',
      browser: 'chromium',
      root: '.out/react-ports/web',
      viewport: { width: 402, height: 874 },
      log: '.e2e/logs/react-ports-web.log',
    }),
    ios(),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
      app: { launchArguments: ['-e', 'BakeE2ENoTransitions', '1'] },
    }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
