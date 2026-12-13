import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';

// node packages/cli/dist/bake.js build --root tests/e2e/react-layout/app --target web
// pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.react-layout.config.ts
export default {
  tests: ['react-layout/*.e2e.ts'],
  targets: ['chromium', 'webkit'].map((browser) =>
    webTarget(web, { name: browser, browser, root: 'react-layout/app/dist/web' }),
  ),
  workers: 1,
} satisfies E2EConfig;
