import { mobile } from '@e2e-dev/mobile';
import { androidTarget } from '@bake-native/testing/targets';
import { ensureLocalDaemon } from './mobile-run.ts';

/** Start the local daemon before the engine prepares its pool. Listing tests and loading a
 *  config for a different target must work without a device or a running daemon. */
export function android(options: Parameters<typeof androidTarget>[1] = {}) {
  const target = androidTarget(mobile, options);
  const env = options.env ?? process.env;
  ensureLocalDaemon(
    target.name,
    Boolean(options.serial || options.deviceName || env.E2E_ANDROID_SERIAL || env.E2E_ANDROID_DEVICE),
  );
  return target;
}
