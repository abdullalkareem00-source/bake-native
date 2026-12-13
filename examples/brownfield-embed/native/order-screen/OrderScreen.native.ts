import type { Int, NativeModule } from '@bake-native/core';

/** What the embedded delivery card tells the UIKit order screen around it. */
export interface OrderScreen extends NativeModule {
  /** The tip in dollars (0: none); the summary's total follows. */
  setTip(dollars: Int): void;
  /** true: leave it at the door; false: hand it over. */
  setDropOff(atDoor: boolean): void;
}
