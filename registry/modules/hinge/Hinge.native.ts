import { NativeModuleRegistry, type NativeModule, type Unsubscribe } from '@bake-native/core';

export type HingeStatus = 'unknown' | 'closed' | 'partiallyOpen' | 'fullyOpen';

export interface HingeState {
  /** Degrees from closed (0) to flat (180). */
  angle: number;
  /** Android reports unknown when the window does not span the fold. */
  status: HingeStatus;
}

export interface Hinge extends NativeModule {
  /** API availability, independent of whether this window has a hinge. */
  isAvailable(): boolean;
  /** Last sensor sample, or null when unavailable. Read after mounting. */
  getState(): HingeState | null;
  onChange(listener: (state: HingeState | null) => void): Unsubscribe;
}
export const Hinge = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Hinge>('Hinge');
declare module '@bake-native/core' {
  interface NativeModules { Hinge: Hinge }
}
