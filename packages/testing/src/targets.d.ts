// Shared e2e targets. See targets.ts. The engine constructor is the config's own (`mobile` from
// @e2e-dev/mobile, `web` from @e2e-dev/web).
import type { AgentDeviceCloudOptions, PcAndroidOptions } from './providers';

export const BUNDLES: {
  readonly iosBrownfield: string;
  readonly androidDemo: string;
  readonly androidBrownfield: string;
};
export const SERVE: string;
export function deviceOrUnset(name: string, env?: Record<string, string | undefined>): string;

type Engine = (options: any) => any;
interface TargetOf<E extends Engine> {
  name: string;
  engine: ReturnType<E>;
  app: Record<string, unknown>;
}
interface Common {
  name?: string;
  bundleId?: string;
  app?: Record<string, unknown>;
  env?: Record<string, string | undefined>;
  [option: string]: unknown;
}

export function iosTarget<E extends Engine>(
  mobile: E,
  options?: Common & { device?: string | readonly string[]; session?: string },
): TargetOf<E>;
export function androidTarget<E extends Engine>(
  mobile: E,
  options?: Common & { serial?: string | readonly string[]; deviceName?: string | readonly string[] },
): TargetOf<E>;
export function cloudMobileTarget<E extends Engine>(
  mobile: E,
  options: Common & { platform: 'ios' | 'android'; provider?: AgentDeviceCloudOptions },
): TargetOf<E>;
export function pcAndroidTarget<E extends Engine>(
  mobile: E,
  options?: Common & { provider?: PcAndroidOptions },
): TargetOf<E>;
export function webTarget<E extends Engine>(
  web: E,
  options: {
    name?: string;
    root: string;
    browser?: string;
    viewport?: { width: number; height: number };
    colorScheme?: 'light' | 'dark';
    reducedMotion?: 'reduce' | 'no-preference';
    log?: string;
    [option: string]: unknown;
  },
): TargetOf<E>;
