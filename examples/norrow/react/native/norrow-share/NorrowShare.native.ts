import type { NativeModule } from '@bake-native/core';

/**
 * Norrow's own native module, shipped inside Norrow.xcframework (`bake package --target ios`);
 * the host app does not register it.
 */
export interface NorrowShare extends NativeModule {
  /** Whether this host can share. */
  readonly available: boolean;
  /**
   * The system share sheet; resolves with whether the user completed a share (false when
   * cancelled).
   * @throws E_NO_WINDOW no window to present the share sheet from
   * @throws E_SHARE the share failed
   */
  share(text: string, url?: string): Promise<boolean>;
}
