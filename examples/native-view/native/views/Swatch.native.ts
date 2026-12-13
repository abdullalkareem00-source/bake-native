import type { NativeView } from '@bake-native/core';

export interface Painted {
  color: string;
  side: number;
}

/**
 * A color swatch drawn by a platform view: the example of a native view an app declares itself (no registry, no @bake-native/octane view).
 * @role img
 * @size 64 64 reports
 */
export interface Swatch extends NativeView {
  /**
   * The fill, a CSS hex color (#rgb or #rrggbb).
   * @default '#3b82f6'
   */
  color?: string;
  /**
   * The side the view reports as its natural size, in px.
   * @default 64
   */
  side?: number;
  /** The platform view drew the color. */
  onPaint(event: Painted): void;
  /** Inverts the fill for a moment. */
  flash(): Promise<void>;
}
