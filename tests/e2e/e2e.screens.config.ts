import type { E2EConfig } from 'e2e';
import { BUNDLES } from '@bake-native/testing/targets';
import { android } from './android-target';
import { ios, iosRun, selectedTargets } from './ios-target';

const targets = selectedTargets();
if (targets.includes('ios') || (targets.length === 0 && process.env.E2E_IOS_DEVICE)) {
  iosRun('set E2E_IOS_DEVICE to a free booted simulator');
}

export default {
  tests: ['screens/*.e2e.ts'],
  targets: [ios(), android({ bundleId: BUNDLES.androidBrownfield })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
