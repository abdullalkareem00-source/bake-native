// Linking: open URLs in other apps (or the browser), and the URL the app was opened with.
//
//   import { native, host } from '@bake-native/core';
//   await native.Linking.openURL('https://bake-native.com');
//   const first = await native.Linking.getInitialURL();
//   const off = host.on('url', (url) => route(url));   // URLs received while running
//
// The spec for Linking.ios.swift, Linking.mac.swift, Linking.kt (Android: ACTION_VIEW intents),
// linking.rs (Windows) and Linking.web.ts. `javascript:`, `data:`, `blob:` and `about:` URLs are
// refused (E_ARGUMENT). URLs received while the app runs are the host event `url` on every host.
import type { NativeModule } from '@bake-native/core';

/**
 * Opens URLs in other apps and tells the URL the app was opened with. URLs received while the app
 * runs reach JS as the host event `url`.
 */
export interface Linking extends NativeModule {
  /**
   * Opens `url` with the app that handles it.
   * @throws E_UNAVAILABLE no app handles the URL
   */
  openURL(url: string): Promise<void>;
  /** Whether some app can open `url`. */
  canOpenURL(url: string): Promise<boolean>;
  /** The URL that launched the app, or null. */
  getInitialURL(): Promise<string | null>;
  /** The URL that launched the app, synchronously (null when the host cannot tell synchronously). */
  getInitialURLSync(): string | null;
}

declare module '@bake-native/core' {
  interface NativeModules {
    Linking: Linking;
  }
}
