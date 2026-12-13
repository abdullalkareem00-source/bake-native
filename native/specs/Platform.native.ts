import type { Int, NativeModule } from '@bake-native/core';

/** What `info()` returns. */
export interface PlatformInfo {
  /** `ios`, `macos`, `android`, `windows`. */
  os: string;
  /** The OS version, `major.minor.patch`. */
  version: string;
  /** The host command protocol this host understands. */
  hostProtocol: Int;
}

/** The OS the app runs on, and an async example. */
export interface Platform extends NativeModule {
  /** `ios`, `macos`, `android`, `windows`. */
  readonly os: string;
  /** The OS, its version and the host protocol. */
  info(): PlatformInfo;
  /** Resolves after `ms` milliseconds with the measured delay (an async example). */
  delay(ms: number): Promise<number>;
}
