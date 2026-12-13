import type { E2EConfig } from 'e2e';
import { android } from './android-target';
import { ios } from './ios-target';

const bundleId = 'com.bakenative.examples.holocards';

export default {
  tests: ['holo-cards/**/*.e2e.ts'],
  targets: [ios({ bundleId }), android({ bundleId })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
