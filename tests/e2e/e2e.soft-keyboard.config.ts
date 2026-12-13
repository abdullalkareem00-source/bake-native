import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { androidTarget, BUNDLES } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

if (selectedTargets().includes('ios')) iosRun('set it to a free booted simulator with this build installed');
const row = process.env.E2E_SOFT_KEYBOARD_ROW ?? 'react/text-onchange';

export default {
  tests: ['text-onchange/soft-keyboard.e2e.ts'],
  targets: [
    ios({ bundleId: process.env.E2E_SOFT_KEYBOARD_IOS_BUNDLE, app: { launchArguments: ['-BakeE2EOpen', row] } }),
    androidTarget(mobile, {
      name: 'android',
      bundleId: BUNDLES.androidBrownfield,
      app: { launchArguments: ['-e', 'BakeE2ENoTransitions', '1', '--es', 'open', row] },
    }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
