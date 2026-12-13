import type { E2EConfig } from 'e2e';
import { ios, iosRun } from './ios-target';

// The Coin list row of the brownfield catalog app's React tab (examples/react-coin-list), opened
// directly (react-coin-list/live-prices.e2e.ts): its prices change while it is on screen.
//   ios  examples/ios-brownfield on E2E_IOS_DEVICE (tests/e2e/ios-build.ts builds and installs it):
//        E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.react-coin-list.config.ts
iosRun('select the simulator with the brownfield app installed');

export default {
  tests: ['react-coin-list/*.e2e.ts'],
  targets: [ios({ app: { launchArguments: ['-BakeE2EOpen', 'react/coin-list'] } })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
