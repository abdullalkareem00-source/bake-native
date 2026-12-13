import type { NativeView } from '@bake-native/core';

export type BlurTint =
  | 'light'
  | 'dark'
  | 'default'
  | 'systemMaterial'
  | 'systemThinMaterial'
  | 'systemUltraThinMaterial';

/**
 * Translucent backdrop blur surface: UIVisualEffectView / NSVisualEffectView on iOS / macOS, RenderEffect blur on Android, acrylic backdrop on Windows, and CSS backdrop-filter on the web.
 * @role presentation
 * @size css
 */
export interface BlurView extends NativeView {
  /**
   * Blur intensity from 0 (transparent) to 100 (maximum blur).
   * @default 50
   */
  intensity?: number;
  /**
   * Material tint applied over the blurred backdrop.
   * @default 'default'
   */
  tint?: BlurTint;
}
