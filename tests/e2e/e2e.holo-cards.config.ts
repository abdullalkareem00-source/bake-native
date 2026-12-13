import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { androidTarget } from '@bake-native/testing/targets';
import { ios } from './ios-target';

const bundleId = 'com.bakenative.examples.holocards';

export default {
  tests: ['holo-cards/**/*.e2e.ts'],
  targets: [ios({ bundleId }), androidTarget(mobile, { bundleId })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
