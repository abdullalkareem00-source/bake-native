import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { mobile } from '@e2e-dev/mobile';
import { cloudMobileTarget, webTarget } from '@bake-native/testing/targets';
import { ios } from './ios-target';

// The same Octane app (examples/app) on two targets, driven by locators only (no agent.* steps,
// so no model calls and no sign-in):
//   web  dist/web (pnpm build → .out/web) served locally, Playwright WebKit at the iPhone 17 Pro
//        Max viewport (440×956 pt)
//   ios  examples/ios-brownfield (com.bakenative.examples.brownfield), already installed on the
//        device. Use one attached E2E_IOS_CLOUD_SESSIONS session or a booted E2E_IOS_DEVICE.
//        Include the focus fixture when building the catalog from the repository root:
//        BAKE_EXTRA_EXAMPLES='keyboard-focus|tests/keyboard-focus|Keyboard focus|Focus and keyboard interaction' examples/ios-brownfield/build-octane.sh
const session = process.env.E2E_IOS_CLOUD_SESSIONS?.trim();
if (session?.includes(',')) throw new Error('The default iOS suite uses one cloud session');
const iosTarget = session
  ? cloudMobileTarget(mobile, { name: 'ios', platform: 'ios', provider: { sessions: [session], overflow: false } })
  : ios();
export default {
  targets: [webTarget(web, { root: '.out/web', viewport: { width: 440, height: 956 } }), iosTarget],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
