import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';

// Build --target web for tests/safe-area and tests/safe-area/react before running.
export default {
  tests: ['safe-area/*.e2e.ts'],
  targets: [
    webTarget(web, { name: 'octane', browser: 'chromium', root: '../safe-area/dist/web' }),
    webTarget(web, { name: 'react', browser: 'chromium', root: '../safe-area/react/dist/web' }),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
