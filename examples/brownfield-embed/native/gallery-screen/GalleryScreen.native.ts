import type { NativeModule } from '@bake-native/core';

export interface GalleryScreen extends NativeModule {
  readonly route: string;
  readonly photoId: string | null;
}
