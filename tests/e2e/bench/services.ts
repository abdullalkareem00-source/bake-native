import { defineService } from 'e2e';
import { prepareAndroidApps, prepareIosDevice } from '../../../benchmarks/prepare.ts';
import { detectConnectedAndroidDevices, detectConnectedIosDevices } from './device-detect';

export type PreparedArmSummary = {
  armKey: string;
  bundleId: string;
  fingerprint: string;
  buildStatus: string;
  installStatus: string;
};

export type BenchBuildServiceValue = {
  prepared: Record<string, PreparedArmSummary[]>;
};

/**
 * `e2e` Service (`defineService` from e2e.com/docs/services):
 * Starts ONCE before any benchmark tests run, ensuring every arm needed for the
 * selected platforms is ready using SHA-256 fingerprint caching
 * (reusing existing builds and skipping reinstalls when fingerprints match).
 */
export const benchBuild = defineService<BenchBuildServiceValue>({
  startupTimeout: 900_000,
  async *start() {
    const prepared: Record<string, PreparedArmSummary[]> = {};
    if (process.env.BENCH_SKIP_PREPARE !== '1') {
      const targetFilter = process.env.BENCH_TARGET_FILTER || '';
      const grep = process.env.BENCH_GREP || '';
      const rebuild = process.env.BENCH_REBUILD === '1';

      if (!targetFilter || targetFilter.split(',').includes('ios')) {
        const iosDev = detectConnectedIosDevices()[0];
        if (iosDev) {
          prepared.ios = await prepareIosDevice({
            udid: iosDev.deviceId,
            grep,
            rebuild,
          });
        }
      }
      if (
        (!targetFilter || targetFilter.split(',').includes('android')) &&
        detectConnectedAndroidDevices().length > 0
      ) {
        prepareAndroidApps({ grep, rebuild });
      }
    }

    yield { prepared };
    // Teardown: leave fingerprint-cached builds installed on the bench device so the
    // next `pnpm bench:run` skips both build and install (0 s overhead).
  },
});
