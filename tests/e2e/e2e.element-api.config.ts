import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { webTarget } from '@bake-native/testing/targets';
import { ios, iosRun } from './ios-target';

// examples/element-api regressions (element-api/*.e2e.ts): Chromium is the reference on web; iOS
// runs the Brownfield app (examples/ios-brownfield, its Octane and React element-api rows).
//   node packages/cli/dist/bake.js build --root examples/element-api --target web
//   pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.element-api.config.ts --target web
//   E2E_IOS_DEVICE=<udid> pnpm --filter @bake-native/e2e-tests exec e2e run --config e2e.element-api.config.ts --target ios
// The simulator preflight and runner cleanup only for a run that includes the iOS leg.
const target = process.argv[process.argv.indexOf('--target') + 1];
if (process.argv.includes('run') && (!process.argv.includes('--target') || target === 'ios')) {
  iosRun('set it to a free booted simulator for the iOS leg (the run never picks one), or pass --target web');
}

export default {
  tests: ['element-api/**/*.e2e.ts'],
  targets: [
    webTarget(web, {
      root: '../../examples/element-api/dist/web',
      browser: 'chromium',
      viewport: { width: 440, height: 956 },
      log: '.e2e/logs/element-api-web.log',
    }),
    ios(),
  ],
  workers: 1,
  retries: 0,
} satisfies E2EConfig;
