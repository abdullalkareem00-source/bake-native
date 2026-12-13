import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';
import { ios, iosRun } from './ios-target';

// tests/a11y-overlays (a11y-overlays/*.e2e.ts): overlay roles and states, and a modal dialog's
// focus. Both renderers run in Chromium or the installed Brownfield app.
//   node packages/cli/dist/bake.js build --root tests/a11y-overlays --target web
//   node packages/cli/dist/bake.js build --root tests/a11y-overlays/react --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.a11y-overlays.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.a11y-overlays.config.ts --target ios
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['a11y-overlays/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../..',
      browser: 'chromium',
      viewport: { width: 440, height: 956 },
      log: '.e2e/logs/a11y-overlays-web.log',
    }),
    ios(),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
