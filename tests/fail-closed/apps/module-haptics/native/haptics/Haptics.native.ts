// Haptics: impact, notification and selection feedback.
//
//   import { native } from '@bake-native/core';
//   native.Haptics.impact('light');
//
// The spec for Haptics.ios.swift (Taptic Engine), Haptics.mac.swift (Force Touch trackpad),
// Haptics.kt (the view's haptic feedback) and Haptics.web.ts (navigator.vibrate). Each call is a
// no-op on hardware without haptics; `supported` says whether the platform has an API for it.
// Windows has no implementation, on purpose: PCs have no haptics hardware an app can drive, and a
// no-op that reports success would hide that. A Windows build that calls native.Haptics fails
// (module-haptics); branch on import.meta.env.BAKE_TARGET around the call.
import type { NativeModule } from '@bake-native/core';

export type ImpactStyle = 'light' | 'medium' | 'heavy' | 'soft' | 'rigid';

export type NotificationType = 'success' | 'warning' | 'error';

/** Haptic feedback (a no-op on hardware without it). */
export interface Haptics extends NativeModule {
  /** Whether this host can play haptics at all. */
  readonly supported: boolean;
  /** An impact (default `medium`). */
  impact(style?: ImpactStyle): void;
  /** A notification pattern (default `success`). */
  notification(type?: NotificationType): void;
  /** A selection change tick. */
  selection(): void;
}

declare module '@bake-native/core' {
  interface NativeModules {
    Haptics: Haptics;
  }
}
