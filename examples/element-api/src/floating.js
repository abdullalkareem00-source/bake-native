// @floating-ui/core with a platform made of element handles: the same code positions on the web
// (DOM elements) and on native targets (@bake-native/octane element handles), synchronously in a layout
// effect, so the first frame already shows the popover where it belongs.
import { computePosition, flip, offset, shift } from '@floating-ui/core';

const rect = (r) => ({ x: r.left, y: r.top, width: r.width, height: r.height });

/** A platform for `position: fixed` popovers clipped to `boundary` (an element filling the screen). */
export function platformFor(boundary) {
  return {
    getElementRects: ({ reference, floating }) => ({
      reference: rect(reference.getBoundingClientRect()),
      floating: { x: 0, y: 0, width: floating.offsetWidth, height: floating.offsetHeight },
    }),
    getDimensions: (el) => ({ width: el.offsetWidth, height: el.offsetHeight }),
    getClippingRect: () => rect(boundary.getBoundingClientRect()),
  };
}

/** Where `floating` goes below `reference` (flipped above / shifted inside `boundary` when it does not fit). */
export function place(reference, floating, boundary) {
  return computePosition(reference, floating, {
    placement: 'bottom-start',
    strategy: 'fixed',
    middleware: [offset(6), flip({ padding: 8, flipAlignment: false }), shift({ padding: 8 })],
    platform: platformFor(boundary),
  });
}
