// StoreReview: ask the OS to show its store rating prompt.
//
//   import { StoreReview } from '../native/store-review/StoreReview.native';
//   if (await StoreReview.isAvailable()) await StoreReview.requestReview();
//
// The spec for StoreReview.ios.swift (AppStore.requestReview in the active window scene),
// StoreReview.mac.swift (AppStore.requestReview in the key window), StoreReview.kt (Google Play
// In-App Review, declared in StoreReview.native.json), store_review.rs (Windows) and
// StoreReview.web.ts. The OS decides whether the prompt appears: it limits how often an app may
// show it, and a resolved requestReview() does not mean the user saw it or rated the app.
//
// Android: isAvailable() is false on a device without the Play Store (most emulator images without
// Google Play), and requestReview() rejects there with E_UNAVAILABLE. A build not installed from
// Play completes the flow without showing the card. Windows and the web have no prompt the module
// can show: isAvailable() is false there and requestReview() rejects with E_UNAVAILABLE.
import { NativeModuleRegistry, type NativeModule } from '@bake-native/core';

/** The store's rating prompt. */
export interface StoreReview extends NativeModule {
  /** Whether requestReview() can ask the OS for the prompt on this host. */
  isAvailable(): Promise<boolean>;
  /**
   * Asks the OS to show the rating prompt. Resolves once the request is handed over, whether or
   * not the OS shows it.
   * @throws E_UNAVAILABLE the host has no prompt (no Play Store), or no window is in front to show it in
   * @throws E_FAILED the store refused the request (Android: Play In-App Review failed)
   */
  requestReview(): Promise<void>;
}

export const StoreReview = /* @__PURE__ */ NativeModuleRegistry.getEnforcing<StoreReview>('StoreReview');

declare module '@bake-native/core' {
  interface NativeModules {
    StoreReview: StoreReview;
  }
}
