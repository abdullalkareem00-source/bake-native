import type { E2EConfig } from 'e2e';
import { ios, iosRun } from './ios-target';

// Install the iOS brownfield app with the controls fixture, then run the tests on the same simulator:
// E2E_IOS_DEVICE=<udid> node tests/e2e/ios-build.ts
// E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.controls.config.ts
iosRun('set it to a free booted simulator');
export default {
  tests: ['controls/**/*.e2e.ts'],
  targets: [ios()],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
