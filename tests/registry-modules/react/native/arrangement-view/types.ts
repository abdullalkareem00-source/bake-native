export type Arrangement = 'split' | 'overlay';
export type Axis = 'horizontal' | 'vertical';
export type ArrangementAxes = Axis | 'both';
export type PrimaryEdge = 'leading' | 'trailing' | 'top' | 'bottom';
export type HingePolicy = 'avoidSeparating' | 'alwaysAvoid' | 'neverAvoid';
export interface Rect { x: number; y: number; width: number; height: number }
export interface Fold extends Rect {
  window: Rect;
  orientation: Axis;
  separating: boolean;
  state: 'flat' | 'halfOpen' | null;
}
export interface SystemLayout {
  width: number;
  height: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
  folds: readonly Fold[];
  occlusions: readonly Rect[];
  horizontalSizeClass: 'compact' | 'regular' | null;
  verticalBarEdge: 'leading' | 'trailing' | null;
}
export interface ArrangementLayout {
  secondaryVisible: boolean;
  axis: Axis | null;
  isOverlapping: boolean;
  hingeSplit: boolean;
}
export interface ArrangementOptions {
  arrangement?: Arrangement;
  axes?: ArrangementAxes;
  primaryEdge?: PrimaryEdge;
  hingePolicy?: HingePolicy;
  /** Minimum gap in dp around an Android fold. */
  hingeGap?: number;
}
export interface ArrangementViewProps extends ArrangementOptions {
  onArrangementLayoutChange?: (layout: ArrangementLayout) => void;
  onSystemLayoutChange?: (layout: SystemLayout) => void;
}
export interface Geometry {
  system: SystemLayout;
  primary: Rect;
  secondary: Rect | null;
  hingeSplit: boolean;
}
