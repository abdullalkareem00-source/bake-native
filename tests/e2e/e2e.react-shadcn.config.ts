import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';

export default {
  tests: ['react-shadcn/settings.e2e.ts', 'react-shadcn/gallery.e2e.ts'],
  targets: ['chromium', 'webkit'].map((browser) =>
    webTarget(web, {
      name: browser,
      browser,
      root: '../../examples/react-shadcn/dist/web',
    }),
  ),
  workers: 1,
} satisfies E2EConfig;
