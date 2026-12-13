// @radix-ui/react-popper on native targets. The published module places its content with
// @floating-ui/dom, which reads `window`, `Element`, computed styles and ResizeObserver. Here:
//
// - The content wrapper is a popover shown in the core's top layer as it mounts, so it paints
//   above the page wherever the content is written (a Portal or not). Inside a DismissableLayer
//   (every Radix overlay's content) it is `popover="auto"` with its anchor as the source: the
//   core closes it for a press outside or Escape / Back, and that light dismiss goes to the
//   layer (radix/dismissable-layer.js), which closes the overlay or, prevented, has it shown
//   again. Without a layer it is `popover="manual"`.
// - The anchor gets an `anchor-name` and the wrapper is placed with CSS anchor positioning
//   (`position-anchor` and `anchor()` insets).
// - Which side it takes and how far it shifts along its anchor are decided by @floating-ui/core
//   itself, with Radix's middleware chain (offset, shift with limitShift, flip, size, arrow,
//   transformOrigin; checked by popper.oracle.test.ts), from the anchor's and
//   the content's boxes (element handles) and the visual viewport, when the content is shown,
//   when a placement prop changes and when the viewport resizes. The core resolves each
//   `anchor()` inset against the anchor's laid-out box after layout, so the content follows its
//   anchor as the page scrolls; the measured position is the fallback, and the offsets are
//   margins.
//
// The wrapper carries the variables and attributes Radix sets: --radix-popper-transform-origin,
// --radix-popper-available-width/height, --radix-popper-anchor-width/height, and data-side /
// data-align on the content. Options that cannot be honoured here throw instead of being
// dropped: `collisionBoundary` (only the viewport is a boundary), `hideWhenDetached` (the core
// does not report an anchor that is clipped by a scroll container) and `updatePositionStrategy:
// 'always'` (no per-frame layout reads).
//
// A `virtualRef` anchor (ContextMenu's point) is not an element: no `anchor-name` names it, so
// the wrapper has no `position-anchor` and its insets are the measured position itself, read
// from the virtual element's getBoundingClientRect when the content is placed (as Floating UI
// reads it). Its content is shown without a source element.
//
// The press that shows the content does not light-dismiss it. On the web an anchor that is the
// popover's source counts as inside it, so a press that went down on the trigger (a menu opens on
// pointerdown) does not close what it opened when it ends. The core light-dismisses for the
// click that ends a press and does not exempt the source, so the anchor records a press it
// received (its pointerdown, until the turn after its pointerup) and content shown during that
// press is shown again when that press's click light-dismisses it. A later press on the anchor
// is outside as before (the core then swallows its click, which is how an open Popover closes
// from its trigger).
import * as React from 'react';
import { jsx } from 'react/jsx-runtime';
import { composeEventHandlers } from '@radix-ui/primitive';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { createContextScope } from '@radix-ui/react-context';
import { Primitive } from '@radix-ui/react-primitive';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';
import { useLightDismiss } from '@radix-ui/react-dismissable-layer';
import { arrow as floatingArrow, computePosition, flip, limitShift, offset, shift, size } from '@floating-ui/core';

export const SIDE_OPTIONS = ['top', 'right', 'bottom', 'left'];
export const ALIGN_OPTIONS = ['start', 'center', 'end'];
const OPPOSITE_SIDE = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };

const POPPER_NAME = 'Popper';
const [createPopperContext, createPopperScope] = createContextScope(POPPER_NAME);
const [PopperProvider, usePopperContext] = createPopperContext(POPPER_NAME);
export { createPopperScope };

function unsupported(part, what, instead) {
  return new Error(`${part}: ${what} is not supported on native targets. Instead: ${instead}.`);
}

/** A dashed ident unique to this Popper, for `anchor-name` / `position-anchor`. */
function useAnchorName() {
  return '--radix-popper-' + React.useId().replace(/[^A-Za-z0-9_-]/g, '');
}

export const Popper = (props) => {
  const { __scopePopper, children } = props;
  const [anchor, setAnchor] = React.useState(null);
  const [virtualAnchor, setVirtualAnchor] = React.useState(false);
  const [placementState, setPlacementState] = React.useState(undefined);
  const anchorName = useAnchorName();
  // Whether a press that went down on the anchor has not ended yet (see the header).
  const pressRef = React.useRef(false);
  return jsx(PopperProvider, {
    scope: __scopePopper,
    pressRef,
    anchor,
    onAnchorChange: setAnchor,
    virtualAnchor,
    onVirtualAnchorChange: setVirtualAnchor,
    anchorName,
    placementState,
    setPlacementState,
    children,
  });
};

const ANCHOR_NAME = 'PopperAnchor';
export const PopperAnchor = React.forwardRef(function PopperAnchor(props, forwardedRef) {
  const { __scopePopper, virtualRef, ...anchorProps } = props;
  const context = usePopperContext(ANCHOR_NAME, __scopePopper);
  const onAnchorChange = context.onAnchorChange;
  const onVirtualAnchorChange = context.onVirtualAnchorChange;
  const virtual = virtualRef?.current;
  if (virtualRef && typeof virtual?.getBoundingClientRect !== 'function')
    throw new Error(`${ANCHOR_NAME}: \`virtualRef.current\` must have a getBoundingClientRect() (a virtual element).`);
  // As published: the anchor is the virtual element, and nothing is rendered for it.
  React.useLayoutEffect(() => {
    if (!virtual) return;
    onVirtualAnchorChange(true);
    onAnchorChange(virtual);
    return () => onVirtualAnchorChange(false);
  }, [virtual, onAnchorChange, onVirtualAnchorChange]);
  if (virtualRef) return null;
  return jsx(ElementAnchor, { context, onAnchorChange, anchorProps, forwardedRef });
});

function ElementAnchor({ context, onAnchorChange, anchorProps, forwardedRef }) {
  const callbackRef = React.useCallback((node) => node && onAnchorChange(node), [onAnchorChange]);
  const composedRefs = useComposedRefs(forwardedRef, callbackRef);
  const [placedSide, placedAlign] = context.placementState ?? [];
  const pressRef = context.pressRef;
  return jsx(Primitive.div, {
    'data-radix-popper-side': placedSide,
    'data-radix-popper-align': placedAlign,
    ...anchorProps,
    onPointerDown: composeEventHandlers(anchorProps.onPointerDown, () => (pressRef.current = true), { checkForDefaultPrevented: false }),
    // Its click follows the pointerup in the same turn.
    onPointerUp: composeEventHandlers(anchorProps.onPointerUp, () => setTimeout(() => (pressRef.current = false), 0), { checkForDefaultPrevented: false }),
    style: { ...anchorProps.style, anchorName: context.anchorName },
    ref: composedRefs,
  });
}

/** `collisionPadding` as Floating UI reads it. */
function paddingOf(value) {
  if (typeof value === 'number') return { top: value, right: value, bottom: value, left: value };
  return { top: 0, right: 0, bottom: 0, left: 0, ...value };
}

/** The viewport the content must stay within. */
function viewport() {
  const vp = globalThis.visualViewport;
  if (!vp || !(vp.width > 0) || !(vp.height > 0))
    throw new Error('PopperContent: the viewport size is not available on this host (visualViewport).');
  return { width: vp.width, height: vp.height };
}

/** Radix's transformOrigin middleware (react-popper 1.4): the arrow's tip, or the aligned edge
 *  when there is no arrow or it cannot point at the anchor. */
const radixTransformOrigin = (options) => ({
  name: 'transformOrigin',
  options,
  fn({ placement, rects, middlewareData }) {
    const hidden = middlewareData.arrow?.centerOffset !== 0;
    const arrowWidth = hidden ? 0 : options.arrowWidth;
    const arrowHeight = hidden ? 0 : options.arrowHeight;
    const [side, align = 'center'] = placement.split('-');
    const noArrowAlign = { start: '0%', center: '50%', end: '100%' }[align];
    const arrowXCenter = (middlewareData.arrow?.x ?? 0) + arrowWidth / 2;
    const arrowYCenter = (middlewareData.arrow?.y ?? 0) + arrowHeight / 2;
    if (side === 'bottom') return { data: { x: hidden ? noArrowAlign : `${arrowXCenter}px`, y: `${-arrowHeight}px` } };
    if (side === 'top')
      return { data: { x: hidden ? noArrowAlign : `${arrowXCenter}px`, y: `${rects.floating.height + arrowHeight}px` } };
    if (side === 'right') return { data: { x: `${-arrowHeight}px`, y: hidden ? noArrowAlign : `${arrowYCenter}px` } };
    return { data: { x: `${rects.floating.width + arrowHeight}px`, y: hidden ? noArrowAlign : `${arrowYCenter}px` } };
  },
});

/**
 * Where Radix's Popper puts its content on the web, from plain boxes: @floating-ui/core's
 * computePosition with Radix's `strategy: 'fixed'` and middleware chain (offset, shift with
 * limitShift when sticky is 'partial', flip, size, arrow, transformOrigin), over a platform that
 * describes the DOM Radix runs in: the anchor's client rect, the content wrapper with the
 * content's size (whose client size Floating UI also measures the arrow against), the viewport
 * as the only clipping rect (no collisionBoundary), and no scale. `anchor` is a client rect; resolves to the placed side
 * and align, the content's client position, its offsets from the anchor's edges and the values
 * Radix publishes.
 */
export async function computePlacement({
  anchor,
  content,
  view,
  side,
  align,
  sideOffset,
  alignOffset,
  avoidCollisions,
  collisionPadding,
  sticky,
  rtl,
  arrow,
  arrowPadding,
}) {
  const floating = { clientWidth: content.width, clientHeight: content.height };
  const reference = {};
  const arrowElement = arrow ? {} : null;
  const platform = {
    getElementRects: () => ({
      reference: { x: anchor.x, y: anchor.y, width: anchor.width, height: anchor.height },
      floating: { x: 0, y: 0, width: content.width, height: content.height },
    }),
    getClippingRect: () => ({ x: 0, y: 0, width: view.width, height: view.height }),
    getDimensions: (element) =>
      element === arrowElement ? { width: arrow.width, height: arrow.height } : { width: content.width, height: content.height },
    isRTL: () => rtl,
  };
  const detectOverflowOptions = { padding: collisionPadding, boundary: [], altBoundary: false };
  const arrowWidth = arrow?.width ?? 0;
  const arrowHeight = arrow?.height ?? 0;
  let available = { width: 0, height: 0 };
  const result = await computePosition(reference, floating, {
    strategy: 'fixed',
    placement: side + (align !== 'center' ? '-' + align : ''),
    platform,
    middleware: [
      offset({ mainAxis: sideOffset + arrowHeight, alignmentAxis: alignOffset }),
      avoidCollisions &&
        shift({ mainAxis: true, crossAxis: false, ...(sticky === 'partial' ? { limiter: limitShift() } : {}), ...detectOverflowOptions }),
      avoidCollisions && flip({ ...detectOverflowOptions }),
      size({
        ...detectOverflowOptions,
        apply: ({ availableWidth, availableHeight }) => {
          available = { width: availableWidth, height: availableHeight };
        },
      }),
      arrowElement && floatingArrow({ element: arrowElement, padding: arrowPadding }),
      radixTransformOrigin({ arrowWidth, arrowHeight }),
    ].filter(Boolean),
  });
  const [placedSide, placedAlign = 'center'] = result.placement.split('-');
  const { x, y } = result;
  const vertical = placedSide === 'top' || placedSide === 'bottom';
  // The gap between the anchor's facing edge and the content, and the content's offset from the
  // anchor's start edge on the alignment axis (what insetsOf writes as margins).
  const mainOffset =
    placedSide === 'bottom'
      ? y - (anchor.y + anchor.height)
      : placedSide === 'top'
        ? anchor.y - (y + content.height)
        : placedSide === 'right'
          ? x - (anchor.x + anchor.width)
          : anchor.x - (x + content.width);
  const arrowData = result.middlewareData.arrow;
  const origin = result.middlewareData.transformOrigin;
  return {
    side: placedSide,
    align: placedAlign,
    mainOffset,
    crossOffset: vertical ? x - anchor.x : y - anchor.y,
    x,
    y,
    anchor,
    view,
    availableWidth: available.width,
    availableHeight: available.height,
    anchorWidth: anchor.width,
    anchorHeight: anchor.height,
    transformOrigin: `${origin.x} ${origin.y}`,
    arrowX: arrowData?.x,
    arrowY: arrowData?.y,
    cannotCenterArrow: arrowData?.centerOffset !== 0,
  };
}

/** The wrapper's insets and margins: the placed side against the anchor's facing edge and the
 *  alignment axis from the anchor's start edge, with the offsets as margins. Each `anchor()`
 *  carries the measured position as its fallback, used while the anchor is not laid out. */
export function insetsOf(placement, { virtual = false } = {}) {
  const px = (n) => `${Math.round(n * 100) / 100}px`;
  // A virtual anchor has no name for anchor(): the measured position is the inset.
  if (virtual)
    return {
      top: px(placement.y),
      right: 'auto',
      bottom: 'auto',
      left: px(placement.x),
      marginTop: '0px',
      marginRight: '0px',
      marginBottom: '0px',
      marginLeft: '0px',
    };
  const { anchor, view } = placement;
  const out = {
    top: 'auto',
    right: 'auto',
    bottom: 'auto',
    left: 'auto',
    marginTop: '0px',
    marginRight: '0px',
    marginBottom: '0px',
    marginLeft: '0px',
  };
  const main = px(placement.mainOffset);
  if (placement.side === 'bottom') {
    out.top = `anchor(bottom, ${px(anchor.y + anchor.height)})`;
    out.marginTop = main;
  } else if (placement.side === 'top') {
    out.bottom = `anchor(top, ${px(view.height - anchor.y)})`;
    out.marginBottom = main;
  } else if (placement.side === 'right') {
    out.left = `anchor(right, ${px(anchor.x + anchor.width)})`;
    out.marginLeft = main;
  } else {
    out.right = `anchor(left, ${px(view.width - anchor.x)})`;
    out.marginRight = main;
  }
  const cross = px(placement.crossOffset);
  if (placement.side === 'top' || placement.side === 'bottom') {
    out.left = `anchor(left, ${px(anchor.x)})`;
    out.marginLeft = cross;
  } else {
    out.top = `anchor(top, ${px(anchor.y)})`;
    out.marginTop = cross;
  }
  return out;
}

const CONTENT_NAME = 'PopperContent';
const [PopperContentProvider, useContentContext] = createPopperContext(CONTENT_NAME);

export const PopperContent = React.forwardRef(function PopperContent(props, forwardedRef) {
  const {
    __scopePopper,
    side = 'bottom',
    sideOffset = 0,
    align = 'center',
    alignOffset = 0,
    arrowPadding = 0,
    avoidCollisions = true,
    collisionBoundary = [],
    collisionPadding = 0,
    sticky = 'partial',
    hideWhenDetached = false,
    updatePositionStrategy = 'optimized',
    onPlaced,
    ...contentProps
  } = props;
  if (!SIDE_OPTIONS.includes(side)) throw new Error(`${CONTENT_NAME}: \`side\` must be one of ${SIDE_OPTIONS.join(', ')}.`);
  if (!ALIGN_OPTIONS.includes(align))
    throw new Error(`${CONTENT_NAME}: \`align\` must be one of ${ALIGN_OPTIONS.join(', ')}.`);
  for (const [name, value] of [
    ['sideOffset', sideOffset],
    ['alignOffset', alignOffset],
    ['arrowPadding', arrowPadding],
  ])
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new Error(`${CONTENT_NAME}: \`${name}\` must be a finite number.`);
  if (
    !(typeof collisionPadding === 'number' && Number.isFinite(collisionPadding)) &&
    !(
      collisionPadding &&
      typeof collisionPadding === 'object' &&
      Object.entries(collisionPadding).every(
        ([k, v]) => ['top', 'right', 'bottom', 'left'].includes(k) && typeof v === 'number' && Number.isFinite(v),
      )
    )
  )
    throw new Error(`${CONTENT_NAME}: \`collisionPadding\` must be a number or { top, right, bottom, left } of numbers.`);
  const boundaries = (Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary]).filter(
    (b) => b !== null,
  );
  if (boundaries.length)
    throw unsupported(
      CONTENT_NAME,
      '`collisionBoundary` (the content collides with the viewport only)',
      'remove the prop, and use `collisionPadding` to keep the content away from the viewport edges',
    );
  if (hideWhenDetached)
    throw unsupported(
      CONTENT_NAME,
      '`hideWhenDetached`',
      'remove the prop, or render the content only where import.meta.env.BAKE_TARGET === "web"',
    );
  if (updatePositionStrategy !== 'optimized')
    throw unsupported(
      CONTENT_NAME,
      `\`updatePositionStrategy: '${updatePositionStrategy}'\``,
      "remove the prop: the content is placed when it is shown, when a placement prop changes and when the viewport resizes",
    );
  if (sticky !== 'partial' && sticky !== 'always')
    throw new Error(`${CONTENT_NAME}: \`sticky\` must be 'partial' or 'always'.`);

  const context = usePopperContext(CONTENT_NAME, __scopePopper);
  const [arrow, setArrow] = React.useState(null);
  const wrapperRef = React.useRef(null);
  const contentRef = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, contentRef);
  const [placement, setPlacement] = React.useState(null);
  const handlePlaced = useCallbackRef(onPlaced);
  const setPlacementState = context.setPlacementState;
  const rtl = props.dir === 'rtl';
  const paddingKey = JSON.stringify(paddingOf(collisionPadding));
  // Each placement resolves after Floating UI's promise; only the latest request applies.
  const placeRequest = React.useRef(0);

  const place = React.useCallback(() => {
    const wrapper = wrapperRef.current;
    const anchor = context.anchor;
    if (!wrapper || !anchor) return;
    const a = anchor.getBoundingClientRect();
    const c = wrapper.getBoundingClientRect();
    // Not shown yet (the host applies showPopover with the next batch): placed once it is.
    if (c.width === 0 && c.height === 0) return false;
    // The arrow's own box, before the rotation that points it at the anchor (Radix's useSize).
    const arrowBox = arrow ? { width: arrow.offsetWidth, height: arrow.offsetHeight } : null;
    const request = ++placeRequest.current;
    computePlacement({
      anchor: { x: a.x, y: a.y, width: a.width, height: a.height },
      content: { width: c.width, height: c.height },
      view: viewport(),
      side,
      align,
      sideOffset,
      alignOffset,
      avoidCollisions,
      collisionPadding: JSON.parse(paddingKey),
      sticky,
      rtl,
      arrow: arrowBox,
      arrowPadding,
    }).then((next) => {
      if (request !== placeRequest.current) return;
      setPlacement((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    });
    return true;
  }, [context.anchor, arrow, side, align, sideOffset, alignOffset, avoidCollisions, paddingKey, sticky, rtl, arrowPadding]);

  // Into the top layer as the content mounts, then placed from its laid-out box.
  const lightDismiss = useLightDismiss();
  const hidingRef = React.useRef(false);
  const anchorRef = React.useRef(context.anchor);
  anchorRef.current = context.anchor;
  const virtualRef = React.useRef(context.virtualAnchor);
  virtualRef.current = context.virtualAnchor;
  const show = React.useCallback(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    if (typeof wrapper.showPopover !== 'function')
      throw new Error(`${CONTENT_NAME}: this host has no top layer (the Popover API) for anchored content.`);
    wrapper.showPopover({ source: virtualRef.current ? undefined : (anchorRef.current ?? undefined) });
  }, []);
  // Shown during a press on the anchor: that press's click does not dismiss it.
  const shownInPressRef = React.useRef(false);
  React.useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    hidingRef.current = false;
    shownInPressRef.current = context.pressRef.current;
    show();
    return () => {
      hidingRef.current = true;
      try {
        wrapper.hidePopover?.();
      } catch {
        // Already removed with the element.
      }
    };
  }, [show]);
  const onToggle = (event) => {
    if (event.newState === 'open') {
      place();
      return;
    }
    if (event.newState !== 'closed' || hidingRef.current || !lightDismiss) return;
    const ownPress = shownInPressRef.current && context.pressRef.current;
    shownInPressRef.current = false;
    if (ownPress || !lightDismiss()) show();
  };
  // Publishing the anchor size can resize the content (e.g. Select's trigger-width minimum).
  // Remeasure after that commit, without depending on the resulting offsets.
  React.useLayoutEffect(() => {
    if (place() !== false) return;
    // Measured on the frames after the show reached the core.
    let frame = 0;
    let tries = 0;
    const retry = () => {
      if (place() === false && ++tries < 10) frame = requestAnimationFrame(retry);
    };
    frame = requestAnimationFrame(retry);
    return () => cancelAnimationFrame(frame);
  }, [place, placement?.anchorWidth, placement?.anchorHeight]);
  React.useEffect(() => {
    const vp = globalThis.visualViewport;
    if (!vp?.addEventListener) return;
    vp.addEventListener('resize', place);
    return () => vp.removeEventListener('resize', place);
  }, [place]);

  const placedSide = placement?.side ?? side;
  const placedAlign = placement?.align ?? align;
  React.useLayoutEffect(() => {
    if (!placement) return;
    setPlacementState([placedSide, placedAlign]);
    return () => setPlacementState(undefined);
  }, [placement, placedSide, placedAlign, setPlacementState]);
  const isPositioned = placement !== null;
  React.useLayoutEffect(() => {
    if (isPositioned) handlePlaced?.();
  }, [isPositioned, handlePlaced]);

  const insets = placement
    ? insetsOf(placement, { virtual: context.virtualAnchor })
    : {
        top: '0px',
        right: 'auto',
        bottom: 'auto',
        left: '0px',
        marginTop: '0px',
        marginRight: '0px',
        marginBottom: '0px',
        marginLeft: '0px',
      };
  const px = (n) => (n === undefined ? undefined : `${n}px`);
  return jsx('div', {
    ref: wrapperRef,
    popover: lightDismiss ? 'auto' : 'manual',
    onToggle,
    'data-radix-popper-content-wrapper': '',
    dir: props.dir,
    style: {
      position: 'fixed',
      positionAnchor: context.virtualAnchor ? undefined : context.anchorName,
      top: insets.top,
      right: insets.right,
      bottom: insets.bottom,
      left: insets.left,
      marginTop: insets.marginTop,
      marginRight: insets.marginRight,
      marginBottom: insets.marginBottom,
      marginLeft: insets.marginLeft,
      padding: 0,
      border: 'none',
      overflow: 'visible',
      backgroundColor: 'transparent',
      color: 'inherit',
      // Measured before it is shown: kept from painting until it is placed.
      visibility: isPositioned ? undefined : 'hidden',
      opacity: isPositioned ? undefined : 0,
      '--radix-popper-transform-origin': placement?.transformOrigin,
      '--radix-popper-available-width': px(placement?.availableWidth),
      '--radix-popper-available-height': px(placement?.availableHeight),
      '--radix-popper-anchor-width': px(placement?.anchorWidth),
      '--radix-popper-anchor-height': px(placement?.anchorHeight),
    },
    children: jsx(PopperContentProvider, {
      scope: __scopePopper,
      placedSide,
      placedAlign,
      onArrowChange: setArrow,
      arrowX: placement?.arrowX,
      arrowY: placement?.arrowY,
      shouldHideArrow: placement ? placement.cannotCenterArrow : true,
      children: jsx(Primitive.div, {
        'data-side': placedSide,
        'data-align': placedAlign,
        ...contentProps,
        style: isPositioned ? contentProps.style : { ...contentProps.style, animationName: 'none' },
        ref: composedRefs,
      }),
    }),
  });
});

const ARROW_NAME = 'PopperArrow';
const ARROW_TRANSFORM = {
  top: 'translateY(100%)',
  right: 'translateY(50%) rotate(90deg) translateX(-50%)',
  bottom: 'rotate(180deg)',
  left: 'translateY(50%) rotate(-90deg) translateX(50%)',
};
const ARROW_ORIGIN = { top: undefined, right: '0 0', bottom: 'center 0', left: '100% 0' };

export const PopperArrow = React.forwardRef(function PopperArrow(props, forwardedRef) {
  const { __scopePopper, asChild, children, width = 10, height = 5, ...arrowProps } = props;
  if (asChild)
    throw unsupported(ARROW_NAME, '`asChild`', 'style the default arrow with className, or render your own element in the content');
  if (arrowProps.style !== undefined)
    throw unsupported(ARROW_NAME, 'an inline `style`', 'style the arrow with className');
  const contentContext = useContentContext(ARROW_NAME, __scopePopper);
  const placedSide = contentContext.placedSide;
  const baseSide = OPPOSITE_SIDE[placedSide];
  // @radix-ui/react-arrow's svg, written here: its wrapper span is what is measured.
  return jsx('span', {
    ref: contentContext.onArrowChange,
    style: {
      position: 'absolute',
      top: baseSide === 'top' ? 0 : contentContext.arrowY,
      right: baseSide === 'right' ? 0 : undefined,
      bottom: baseSide === 'bottom' ? 0 : undefined,
      left: baseSide === 'left' ? 0 : contentContext.arrowX,
      transformOrigin: ARROW_ORIGIN[placedSide],
      transform: ARROW_TRANSFORM[placedSide],
      visibility: contentContext.shouldHideArrow ? 'hidden' : undefined,
    },
    children: jsx('svg', {
      ...arrowProps,
      ref: forwardedRef,
      width,
      height,
      viewBox: '0 0 30 10',
      preserveAspectRatio: 'none',
      style: { display: 'block' },
      children: jsx('polygon', { points: '0,0 30,0 15,10' }),
    }),
  });
});

export { Popper as Root, PopperAnchor as Anchor, PopperContent as Content, PopperArrow as Arrow };
