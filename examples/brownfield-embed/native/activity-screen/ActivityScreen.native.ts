import type { Int, NativeModule } from '@bake-native/core';

/** What the embedded steps chart tells the SwiftUI home screen around it. */
export interface ActivityScreen extends NativeModule {
  /** The bar tapped: its day and step count. */
  showDay(day: string, steps: Int): void;
  /** Back to today. */
  clearDay(): void;
}
