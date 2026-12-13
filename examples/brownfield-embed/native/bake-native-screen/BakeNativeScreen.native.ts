import type { NativeModule } from '@bake-native/core';

/** The screen's service defines its routes and performs navigation on the main thread. */
export interface BakeNativeScreen extends NativeModule {
  push(route: string, template: string, screenArguments: Record<string, Record<string, unknown>>): void;
  pop(): void;
  postponeEnterTransition(): void;
  startPostponedEnterTransition(): void;
}
