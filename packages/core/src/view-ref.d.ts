import type { Transform } from './transform.js';

/**
 * What the `ref` of a `View` holds: the view's transform and opacity, set from a frame loop
 * without a render.
 *
 *   const ball = useRef<ViewRef>(null);
 *   <View ref={ball} />
 *   ball.current?.setTransform(transform().translate(x, y));
 *
 * Both write the view's inline style, as `element.style.transform = ...` does on the web. On
 * native targets the values go straight to the view: no render, no batch, no restyle and no
 * layout. A later render that changes the view's `style.transform` or `style.opacity` sets that
 * property again.
 */
export interface ViewRef {
  /** Sets the view's transform: `transform().translate(x, y).rotate(deg).scale(s)`. */
  setTransform(transform: Transform): void;
  /** Replaces the transform with a translation, equivalent to setTransform(transform().translate(x, y)). */
  setTransform(x: number, y: number): void;
  /** Sets the view's opacity, 0 ... 1. */
  setOpacity(opacity: number): void;
}
