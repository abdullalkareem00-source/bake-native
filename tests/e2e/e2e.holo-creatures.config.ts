import type { E2EConfig } from 'e2e';
import { ios, iosRun } from './ios-target';

// Creature cards in both renditions of Holo Cards in the Brownfield app.
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.holo-creatures.config.ts
iosRun('select the simulator with the brownfield app installed');

export default {
  tests: ['holo-cards/creatures.e2e.ts'],
  targets: [
    ios({ name: 'ios-react', app: { launchArguments: ['-BakeE2EOpen', 'react/holo-cards'] } }),
    ios({ name: 'ios-octane', app: { launchArguments: ['-BakeE2EOpen', 'holo-cards-octane'] } }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
