import type { E2EConfig } from 'e2e';
import { ios, iosRun, selectedTargets } from './ios-target';

// examples/pretext's 10k chat, Octane and React rows of the brownfield catalog app
// (pretext-chat/scroll.e2e.ts): the visible part of the chat is filled with rows after fast
// flings, a jump to the end and flings back up.
//   ios  examples/ios-brownfield (Debug: the e2e hooks): examples/ios-brownfield/build-octane.sh,
//        then build and install the app on E2E_IOS_DEVICE:
//        E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.pretext-chat.config.ts
if (selectedTargets().length === 0 || selectedTargets().includes('ios'))
  iosRun('select the simulator with the brownfield app installed');

export default {
  tests: ['pretext-chat/scroll.e2e.ts'],
  targets: [ios()],
  workers: 1,
  actionTimeout: 30000,
  assertionTimeout: 12000,
  retries: 0,
} satisfies E2EConfig;
