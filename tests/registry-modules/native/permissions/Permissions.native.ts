// Permissions: query and request OS runtime permissions.
//
//   import { Permissions } from '../native/permissions/Permissions.native';
//   const current = await Permissions.status('camera');
//   if (current === 'undetermined') {
//     const next = await Permissions.request('camera');
//   }
//
// The spec for Permissions.ios.swift, Permissions.mac.swift, Permissions.kt (Android),
// permissions.rs (Windows) and Permissions.web.ts.
import { NativeModuleRegistry, type NativeModule } from '@bake-native/core';

/** A system capability whose access the host OS gates behind user consent. */
export type PermissionName =
  | 'camera'
  | 'photos'
  | 'microphone'
  | 'location'
  | 'locationAlways'
  | 'notifications'
  | 'biometrics'
  | 'contacts'
  | 'calendars'
  | 'bluetooth';

/** The current authorization state for a permission. */
export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'restricted' | 'limited';

/**
 * Query and request OS runtime permissions.
 * @throws E_UNAVAILABLE the permission API is unavailable on this host
 * @throws E_FAILED querying or requesting the permission failed
 */
export interface Permissions extends NativeModule {
  /** Returns the current authorization state without prompting the user. */
  status(name: PermissionName): Promise<PermissionState>;
  /** Requests the permission from the user (when possible) and returns the resulting state. */
  request(name: PermissionName): Promise<PermissionState>;
  /**
   * Returns `true` only if calling `request(name)` can still display an OS runtime prompt
   * (`false` when already `'granted'`, `'restricted'`, permanently `'denied'`, or on platforms
   * without modal runtime prompts).
   */
  canAskAgain(name: PermissionName): Promise<boolean>;
}

export const Permissions = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Permissions>('Permissions');

declare module '@bake-native/core' {
  interface NativeModules {
    Permissions: Permissions;
  }
}
