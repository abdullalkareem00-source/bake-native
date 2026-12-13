import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';

const chromium = (name: string, dist: string) =>
  webTarget(web, {
    name,
    browser: 'chromium',
    root: `../../examples/bouncing-balls/react/${dist}/web`,
  });

export default {
  tests: ['react-bouncing-balls/*.e2e.ts'],
  // The State variant, and the ref variant (VITE_BAKE_VIEW_REF=1 with --out dist/refs), whose
  // frame loop writes each ball's inline transform through its View ref.
  targets: [chromium('chromium', 'dist'), chromium('chromium-refs', 'dist/refs')],
  workers: 1,
} satisfies E2EConfig;
