import type { E2EConfig } from 'e2e';
import { ios, iosRun } from './ios-target';

// holo-cards/*.e2e.ts on the brownfield catalog app: the React tab's Holo Cards row
// (examples/holo-cards/react) and the Octane original as an extra row of the e2e build, each
// opened directly. The standalone app is e2e.holo-cards.config.ts.
//   ios  examples/ios-brownfield built by tests/e2e/ios-build.ts (it bundles `holo-cards-octane`),
//        installed on E2E_IOS_DEVICE:
//        E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.holo-cards-brownfield.config.ts
iosRun('select the simulator with the brownfield app installed');

export default {
  tests: ['holo-cards/open-pack.e2e.ts'],
  targets: [
    ios({ name: 'ios-react', app: { launchArguments: ['-BakeE2EOpen', 'react/holo-cards'] } }),
    ios({ name: 'ios-octane', app: { launchArguments: ['-BakeE2EOpen', 'holo-cards-octane'] } }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
