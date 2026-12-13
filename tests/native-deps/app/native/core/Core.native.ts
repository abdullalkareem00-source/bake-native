import type { NativeModule } from '@bake-native/core';

/** A module whose implementations call their native dependencies (Core.native.json). */
export interface Core extends NativeModule {
  ping(): void;
}
