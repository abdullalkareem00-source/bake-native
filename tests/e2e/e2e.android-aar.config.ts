import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';
import { androidTarget } from '@bake-native/testing/targets';

export default {
  tests: ['android-runtime-aar/consumer.e2e.ts'],
  targets: [androidTarget(mobile, { name: 'android-aar', bundleId: 'com.bakenative.aarapp' })],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
