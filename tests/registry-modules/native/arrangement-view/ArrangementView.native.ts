import type { NativeView } from '@bake-native/core';

/** Geometry in logical units, serialized together so both panes update atomically. */
export interface ArrangementGeometry {
  snapshot: string;
}

/**
 * Two stable child slots, primary first.
 * @role region
 * @size css
 * @interactive
 */
export interface ArrangementView extends NativeView {
  arrangement?: string;
  axes?: string;
  primaryEdge?: string;
  hingePolicy?: string;
  hingeGap?: number;
  observeOnly?: boolean;
  mounted?: boolean;
  onGeometry(event: ArrangementGeometry): void;
}
