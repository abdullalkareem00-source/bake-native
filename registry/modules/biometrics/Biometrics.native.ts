// Biometrics: Face ID, Touch ID, Optic ID, Android BiometricPrompt, and Windows Hello.
//
//   import { Biometrics } from '../native/biometrics/Biometrics.native';
//   if (await Biometrics.isAvailable()) {
//     const res = await Biometrics.authenticate({ promptMessage: 'Unlock vault' });
//   }
//
// The spec for Biometrics.swift (iOS and macOS: LocalAuthentication), Biometrics.kt (Android:
// BiometricManager / BiometricPrompt), biometrics.rs (Windows) and Biometrics.web.ts.
import { NativeModuleRegistry, type NativeModule } from '@bake-native/core';

/** Biometric modality reported by the host platform. */
export type BiometryType =
  | 'touchId'
  | 'faceId'
  | 'opticId'
  | 'fingerprint'
  | 'face'
  | 'iris'
  | 'windowsHello';

/** Structured failure reason returned when `BiometricAuthResult.success` is `false`. */
export type BiometricErrorCode =
  | 'cancelled'
  | 'lockout'
  | 'notEnrolled'
  | 'unavailable'
  | 'failed';

/** Options presented in the OS biometric authentication prompt. */
export interface BiometricPromptOptions {
  /** Human-readable reason shown to the user (must not be empty). */
  promptMessage: string;
  /** Label for the cancel button (where the OS allows customizing it). */
  cancelLabel?: string;
  /** Label for the device-passcode fallback button (Apple). */
  fallbackLabel?: string;
  /** Require biometrics only without falling back to the device passcode/PIN. */
  disableDeviceFallback?: boolean;
}

/** Result of an authentication prompt. */
export interface BiometricAuthResult {
  /** Whether the user successfully authenticated. */
  success: boolean;
  /** Typed failure reason when `success` is false. */
  code?: BiometricErrorCode;
  /** Human-readable error or cancellation reason when `success` is false. */
  error?: string;
}

/**
 * Local biometric authentication (Face ID, Touch ID, Optic ID, fingerprint, face, iris, Windows Hello).
 * @throws E_ARGUMENT empty `promptMessage`
 */
export interface Biometrics extends NativeModule {
  /** Whether the device has biometric hardware supported by the OS. */
  isAvailable(): Promise<boolean>;
  /** Whether at least one biometric credential is enrolled on the device. */
  isEnrolled(): Promise<boolean>;
  /** The biometric modalities supported on this device. */
  supportedTypes(): Promise<BiometryType[]>;
  /**
   * Prompts the user to authenticate with biometrics (or device credentials if allowed).
   * @permission biometrics
   */
  authenticate(options: BiometricPromptOptions): Promise<BiometricAuthResult>;
}

export const Biometrics = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<Biometrics>('Biometrics');

declare module '@bake-native/core' {
  interface NativeModules {
    Biometrics: Biometrics;
  }
}
