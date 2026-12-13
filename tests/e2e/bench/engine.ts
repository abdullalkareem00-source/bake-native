import { defineEngine } from '@e2e-dev/core/engine';
import type { ConnectedBenchDevice } from './device-detect';

/**
 * Lightweight physical-device benchmark engine for `e2e` (`e2e.com`).
 *
 * Binds directly to an auto-detected connected physical device (iOS via `devicectl` or
 * Android via `adb`) so running `pnpm bench:run` on any machine benchmarks whichever
 * real phone is attached to that machine and updates `benchmarks/results/latest.json`.
 */
export function benchDeviceEngine(device: ConnectedBenchDevice) {
  return defineEngine({
    name: `bake-bench-${device.platform}`,
    version: '1.0.0',
    spiVersion: 1,
    platform: device.platform,
    workers: 1,
    isolation: 'attempt',
    startAttempt: async () => {},
    endAttempt: async () => {},
    dispose: async () => {},
    observe: async () => ({
      root: { ref: 'root', role: 'application', name: `bench-${device.deviceKey}`, children: [] },
      viewport: { width: 390, height: 844 },
    }),
    locate: async () => [],
    actions: ['tap'],
    perform: async () => {},
    session: {
      restart: async () => {},
    },
    fixtures: {
      device: (context: any) =>
        context.fixture(
          'device',
          {
            info: async () => device,
          },
          {
            info: { kind: 'resource', label: () => `device.info(${device.name} / ${device.model})` },
          },
        ),
    },
  });
}
