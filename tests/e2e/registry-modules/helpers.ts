// Shared launch and verification helpers for the all-20 first-party BakeNative modules e2e suite
// (registered in tests/e2e/scenarios.ts under tests/e2e/e2e.scenarios.config.ts).
import { BUNDLES } from '@bake-native/testing/targets';
import { type Fixtures, SCENARIOS } from '../scenarios';

export const APP = BUNDLES.iosBrownfield;
export const SCREEN = SCENARIOS['registry-modules'].screen;

/** Expected `result-<slug>` patterns for all 20 first-party BakeNative registry modules. */
export const MODULE_PATTERNS = {
  hinge: /^hinge: pass available=(true|false)$/,
  'app-info': /^app-info: pass os=.+$/,
  clipboard: /^clipboard: pass (roundtrip=bake-e2e-clip|gated=E_(PERMISSION|UNAVAILABLE))$/,
  haptics: /^haptics: pass impact\+notification\+selection$/,
  linking: /^linking: pass canOpen=(true|false) initial=.+$/,
  share: /^share: pass empty=E_ARGUMENT$/,
  'store-review': /^store-review: pass available=(true|false)$/,
  'secure-storage': /^secure-storage: pass (unavailable=E_UNAVAILABLE|roundtrip=ok)$/,
  permissions: /^permissions: pass camera=(granted|denied|undetermined|limited|unavailable) ask=(true|false)$/,
  'activity-result': /^activity-result: pass validated=4\/4$/,
  'file-system': /^file-system: pass crud\+dir\+err=ok$/,
  lifecycle: /^lifecycle: pass state=(active|inactive|background) sub=ok$/,
  biometrics: /^biometrics: pass available=(true|false) types=\d+ arg=E_ARGUMENT$/,
  network: /^network: pass connected=(true|false) type=.+$/,
  notifications: /^notifications: pass validated=3 pending=\d+$/,
  location: /^location: pass enabled=(true|false) arg=E_ARGUMENT$/,
  audio: /^audio: pass loaded=(true|false) arg=E_ARGUMENT unload=ok$/,
  'screen-utils': /^screen-utils: pass orientation=.+ arg=E_ARGUMENT$/,
  crypto: /^crypto: pass sha256\+hmac\+rand\+uuid=ok$/,
  sqlite: /^sqlite: pass (unavailable=E_UNAVAILABLE|crud\+batch\+close=ok)$/,
} as const;

export type ModuleSlug = keyof typeof MODULE_PATTERNS;

/**
 * Opens the `tests/registry-modules` verifier app, optionally focused on a single module slug.
 *
 * - Web: opens `/tests/registry-modules/dist/web/` (+ optional `?module=<slug>`) via `e2e.scenarios.config.ts`
 * - iOS: relaunches the brownfield app with `-BakeE2EOpen octane/registry-modules` (+ optional `-BakeModule <slug>`)
 * - Android: relaunches the brownfield app with `--es open octane/registry-modules` (+ optional `--es BakeModule <slug>`)
 */
export async function openVerifier({ app, device, platform }: Fixtures, moduleSlug?: string) {
  const spec = SCENARIOS['registry-modules'];
  if (platform === 'web') {
    const path = moduleSlug ? `${spec.webPath}?module=${encodeURIComponent(moduleSlug)}` : spec.webPath;
    return app.open(path);
  }
  const launchArguments =
    platform === 'ios'
      ? ['-BakeE2EOpen', spec.screen, ...(moduleSlug ? ['-BakeModule', moduleSlug] : [])]
      : [
          '-e',
          'BakeE2ENoTransitions',
          '1',
          '--es',
          'open',
          spec.screen,
          ...(moduleSlug ? ['--es', 'BakeModule', moduleSlug] : []),
        ];
  await device.openApp(platform === 'ios' ? BUNDLES.iosBrownfield : BUNDLES.androidBrownfield, {
    relaunch: true,
    launchArguments,
  });
}

/**
 * Opens the brownfield app directly on its 3rd `Native Modules` tab (`nm-all` + `nm-<slug>` rows).
 * On web, opens the verifier at `SCENARIOS['registry-modules'].webPath`.
 */
export async function openNativeModulesTab({ app, device, platform }: Fixtures) {
  if (platform === 'web') return app.open(SCENARIOS['registry-modules'].webPath);
  const launchArguments =
    platform === 'ios'
      ? ['-BakeE2ETab', 'native-modules']
      : ['-e', 'BakeE2ENoTransitions', '1', '--es', 'BakeE2ETab', 'native-modules'];
  await device.openApp(platform === 'ios' ? BUNDLES.iosBrownfield : BUNDLES.androidBrownfield, {
    relaunch: true,
    launchArguments,
  });
}

/**
 * Scrolls a scrollable list until `data-testid="<testId>"` is visible on mobile (no `scrollIntoView`
 * on the mobile engine), then waits for it. Call only after a top-of-screen landmark is visible.
 */
export async function scrollToTestId(screen: any, platform: string, testId: string, maxSwipes = 12) {
  const target = screen.getByTestId(testId);
  if (platform === 'web') {
    await target.waitFor();
    return target;
  }
  for (let i = 0; i < maxSwipes && !(await target.isVisible()); i++) {
    await screen.swipe({ direction: 'down' });
  }
  await target.waitFor();
  return target;
}

/**
 * Opens the verifier focused on `slug`, taps `test-<slug>`, and waits for `result-<slug>` to match
 * the expected pass pattern.
 */
export async function verifyModule(
  f: Fixtures,
  slug: ModuleSlug,
  expected: RegExp = MODULE_PATTERNS[slug],
  timeout = 15000,
) {
  await openVerifier(f, slug);
  await f.screen.getByTestId(`test-${slug}`).tap();
  await f.screen.getByTestId(`result-${slug}`).filter({ hasText: expected }).waitFor({ timeout });
}
