import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { BUNDLES, androidTarget } from '@bake-native/testing/targets';
import { ios, iosRun, selectedTargets } from './ios-target';

const targets = selectedTargets();
if (targets.includes('ios') || (targets.length === 0 && process.env.E2E_IOS_DEVICE)) {
  iosRun('set E2E_IOS_DEVICE to a free booted simulator');
}

export default {
  tests: ['screens/*.e2e.ts'],
  targets: [ios(), androidTarget(mobile, { bundleId: BUNDLES.androidBrownfield })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
