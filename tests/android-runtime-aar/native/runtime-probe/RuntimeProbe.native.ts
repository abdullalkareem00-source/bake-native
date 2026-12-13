import type { NativeModule } from '@bake-native/core';

export interface RuntimeProbe extends NativeModule {
  label(): Promise<string>;
}
