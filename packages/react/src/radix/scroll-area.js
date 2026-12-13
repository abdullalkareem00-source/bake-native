// @radix-ui/react-scroll-area on native targets: the published root, viewport, scrollbars (hover,
// scroll, auto, always), thumb and corner, with what they ask of the DOM made native.
// - No <style> element: it hides the browser's own scrollbars, and native scroll views draw none.
// - Sizes are read again when the viewport, the content or a scrollbar is laid out at a new size
//   (their `layout` event) instead of on a ResizeObserver; the first read is on the frame after
//   they mount, as the observer's first callback is.
// - The viewport's scroll reaches the scrollbars and the thumb through its `scroll` event (element
//   handles take no `scroll` listener), and the thumb follows it through its `style` prop, not a
//   write to `element.style.transform`. A drag on a scrollbar scrolls the viewport with
//   `scrollTo()` (element handles have no `scrollTop` setter).
// - A wheel over a scrollbar scrolls the viewport through the scrollbar's own `wheel` listener
//   (where the target delivers wheel events), not a `document` listener.
// - The content box is `min-width: 100%; width: fit-content` (the published `display: table`
//   shrink-to-fit width, which native targets do not lay out), and inline values the published
//   module writes with var() are written resolved: the thumb's size and the scrollbar's inset from
//   the corner (checked-host.js takes no var() from a spread). The root and the scrollbar still
//   set the custom properties.
// - The drag does not write `user-select` on document.body or `scroll-behavior` on the viewport:
//   native targets select no text while a pointer is captured, and scrollTo() does not animate.
import * as React from 'react';
import { Primitive } from '@radix-ui/react-primitive';
import { Presence } from '@radix-ui/react-presence';
import { createSlottable } from '@radix-ui/react-slot';
import { createContextScope } from '@radix-ui/react-context';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';
import { useDirection } from '@radix-ui/react-direction';
import { composeEventHandlers } from '@radix-ui/primitive';
import { jsx } from 'react/jsx-runtime';
import { laidOut } from './layout.js';

// Wheel events reach elements on the desktop targets and Android (native-support.json).
const WHEEL = typeof __BAKE_TARGET__ === 'undefined' || __BAKE_TARGET__ !== 'ios';

const SCROLL_AREA_NAME = 'ScrollArea';
const [createScrollAreaContext, createScrollAreaScope] = createContextScope(SCROLL_AREA_NAME);
const [ScrollAreaProvider, useScrollAreaContext] = createScrollAreaContext(SCROLL_AREA_NAME);

/** Listeners of one kind of viewport news ('scroll', 'resize'). */
function createChannel() {
  const listeners = new Set();
  return {
    emit: (event) => listeners.forEach((fn) => fn(event)),
    listen(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const ScrollArea = React.forwardRef(function ScrollArea(props, forwardedRef) {
  const { __scopeScrollArea, type = 'hover', dir, scrollHideDelay = 600, ...scrollAreaProps } = props;
  const [scrollArea, setScrollArea] = React.useState(null);
  const [viewport, setViewport] = React.useState(null);
  const [content, setContent] = React.useState(null);
  const [scrollbarX, setScrollbarX] = React.useState(null);
  const [scrollbarY, setScrollbarY] = React.useState(null);
  const [cornerWidth, setCornerWidth] = React.useState(0);
  const [cornerHeight, setCornerHeight] = React.useState(0);
  const [scrollbarXEnabled, setScrollbarXEnabled] = React.useState(false);
  // Start with vertical scrolling enabled on render 1 so `.baked` frame 0 creates `VIEW_KIND_SCROLL`
  // directly and adoption reuses it with `viewsCreatedOnAdopt == 0`. After mount, if no vertical
  // `ScrollAreaScrollbar` registered (e.g. horizontal-only ScrollArea), turn Y off in the same
  // effect batch where X turns on so the viewport remains `VIEW_KIND_SCROLL`.
  const [scrollbarYEnabled, setScrollbarYEnabled] = React.useState(true);
  const verticalBarCountRef = React.useRef(0);
  const onScrollbarYEnabledChange = React.useCallback((enabled) => {
    verticalBarCountRef.current = Math.max(0, verticalBarCountRef.current + (enabled ? 1 : -1));
    setScrollbarYEnabled(verticalBarCountRef.current > 0);
  }, []);
  React.useEffect(() => {
    if (verticalBarCountRef.current === 0) setScrollbarYEnabled(false);
  }, []);
  const [channels] = React.useState(() => ({ scroll: createChannel(), resize: createChannel() }));
  const composedRefs = useComposedRefs(forwardedRef, setScrollArea);
  const direction = useDirection(dir);
  return jsx(ScrollAreaProvider, {
    scope: __scopeScrollArea,
    type,
    dir: direction,
    scrollHideDelay,
    scrollArea,
    viewport,
    onViewportChange: setViewport,
    content,
    onContentChange: setContent,
    scrollbarX,
    onScrollbarXChange: setScrollbarX,
    scrollbarXEnabled,
    onScrollbarXEnabledChange: setScrollbarXEnabled,
    scrollbarY,
    onScrollbarYChange: setScrollbarY,
    scrollbarYEnabled,
    onScrollbarYEnabledChange,
    cornerWidth,
    cornerHeight,
    onCornerWidthChange: setCornerWidth,
    onCornerHeightChange: setCornerHeight,
    channels,
    children: jsx(Primitive.div, {
      dir: direction,
      ...scrollAreaProps,
      ref: composedRefs,
      style: {
        position: 'relative',
        '--radix-scroll-area-corner-width': cornerWidth + 'px',
        '--radix-scroll-area-corner-height': cornerHeight + 'px',
        ...props.style,
      },
    }),
  });
});

/** Runs `onResize` on the frame after `element` mounts and whenever the area's boxes are laid out
 *  at a new size (the published ResizeObserver's callbacks). */
function useResize(context, element, onResize) {
  const handleResize = useCallbackRef(onResize);
  React.useLayoutEffect(() => {
    if (!element) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (laidOut() ? handleResize() : schedule()));
    };
    schedule();
    const stop = context.channels.resize.listen(schedule);
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [element, handleResize, context.channels]);
}

const VIEWPORT_NAME = 'ScrollAreaViewport';
const Slottable = createSlottable(VIEWPORT_NAME);
export const ScrollAreaViewport = React.forwardRef(function ScrollAreaViewport(props, forwardedRef) {
  const { __scopeScrollArea, children, nonce, disableImplicitContentElement, ...viewportProps } = props;
  const context = useScrollAreaContext(VIEWPORT_NAME, __scopeScrollArea);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref, context.onViewportChange);
  const canSlotOntoChildren = React.isValidElement(children);
  return jsx(Primitive.div, {
    'data-radix-scroll-area-viewport': '',
    ...viewportProps,
    ref: composedRefs,
    style: {
      overflowX: context.scrollbarXEnabled ? 'scroll' : 'hidden',
      overflowY: context.scrollbarYEnabled ? 'scroll' : 'hidden',
      ...props.style,
    },
    onScroll: composeEventHandlers(props.onScroll, (event) => context.channels.scroll.emit(event)),
    onLayout: composeEventHandlers(props.onLayout, (event) => context.channels.resize.emit(event)),
    children: disableImplicitContentElement
      ? children
      : canSlotOntoChildren
        ? jsx(Slottable, {
            child: children,
            children: (slottable) => jsx(ScrollAreaContent, { __scopeScrollArea, children: slottable }),
          })
        : jsx(Slottable, { children: jsx(ScrollAreaContent, { __scopeScrollArea, children }) }),
  });
});

const CONTENT_NAME = 'ScrollAreaContent';
export const ScrollAreaContent = React.forwardRef(function ScrollAreaContent(props, forwardedRef) {
  const { __scopeScrollArea, children, ...contentProps } = props;
  const context = useScrollAreaContext(CONTENT_NAME, __scopeScrollArea);
  const composedRefs = useComposedRefs(forwardedRef, context.onContentChange);
  return jsx(Primitive.div, {
    ...contentProps,
    ref: composedRefs,
    style: { minWidth: '100%', width: 'fit-content', ...props.style },
    onLayout: composeEventHandlers(props.onLayout, (event) => context.channels.resize.emit(event)),
    children,
  });
});

const SCROLLBAR_NAME = 'ScrollAreaScrollbar';
export const ScrollAreaScrollbar = React.forwardRef(function ScrollAreaScrollbar(props, forwardedRef) {
  const { forceMount, ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const { onScrollbarXEnabledChange, onScrollbarYEnabledChange } = context;
  const isHorizontal = props.orientation === 'horizontal';
  React.useEffect(() => {
    if (isHorizontal) onScrollbarXEnabledChange(true);
    else onScrollbarYEnabledChange(true);
    return () => {
      if (isHorizontal) onScrollbarXEnabledChange(false);
      else onScrollbarYEnabledChange(false);
    };
  }, [isHorizontal, onScrollbarXEnabledChange, onScrollbarYEnabledChange]);
  return context.type === 'hover'
    ? jsx(ScrollAreaScrollbarHover, { ...scrollbarProps, ref: forwardedRef, forceMount })
    : context.type === 'scroll'
      ? jsx(ScrollAreaScrollbarScroll, { ...scrollbarProps, ref: forwardedRef, forceMount })
      : context.type === 'auto'
        ? jsx(ScrollAreaScrollbarAuto, { ...scrollbarProps, ref: forwardedRef, forceMount })
        : context.type === 'always'
          ? jsx(ScrollAreaScrollbarVisible, { ...scrollbarProps, ref: forwardedRef, 'data-state': 'visible' })
          : null;
});

const ScrollAreaScrollbarHover = React.forwardRef(function ScrollAreaScrollbarHover(props, forwardedRef) {
  const { forceMount, ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    const scrollArea = context.scrollArea;
    if (!scrollArea) return;
    let hideTimer = 0;
    const handlePointerEnter = () => {
      clearTimeout(hideTimer);
      setVisible(true);
    };
    const handlePointerLeave = () => {
      hideTimer = setTimeout(() => setVisible(false), context.scrollHideDelay);
    };
    scrollArea.addEventListener('pointerenter', handlePointerEnter);
    scrollArea.addEventListener('pointerleave', handlePointerLeave);
    return () => {
      clearTimeout(hideTimer);
      scrollArea.removeEventListener('pointerenter', handlePointerEnter);
      scrollArea.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [context.scrollArea, context.scrollHideDelay]);
  return jsx(Presence, {
    present: forceMount || visible,
    children: jsx(ScrollAreaScrollbarAuto, {
      'data-state': visible ? 'visible' : 'hidden',
      ...scrollbarProps,
      ref: forwardedRef,
    }),
  });
});

const SCROLL_MACHINE = {
  hidden: { SCROLL: 'scrolling' },
  scrolling: { SCROLL_END: 'idle', POINTER_ENTER: 'interacting' },
  interacting: { SCROLL: 'interacting', POINTER_LEAVE: 'idle' },
  idle: { HIDE: 'hidden', SCROLL: 'scrolling', POINTER_ENTER: 'interacting' },
};

const ScrollAreaScrollbarScroll = React.forwardRef(function ScrollAreaScrollbarScroll(props, forwardedRef) {
  const { forceMount, ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const isHorizontal = props.orientation === 'horizontal';
  const debounceScrollEnd = useDebounceCallback(() => send('SCROLL_END'), 100);
  const [state, send] = React.useReducer((s, event) => SCROLL_MACHINE[s][event] ?? s, 'hidden');
  React.useEffect(() => {
    if (state !== 'idle') return;
    const hideTimer = setTimeout(() => send('HIDE'), context.scrollHideDelay);
    return () => clearTimeout(hideTimer);
  }, [state, context.scrollHideDelay]);
  React.useEffect(() => {
    const viewport = context.viewport;
    if (!viewport) return;
    const scrollDirection = isHorizontal ? 'scrollLeft' : 'scrollTop';
    let prevScrollPos = laidOut() ? viewport[scrollDirection] : 0;
    return context.channels.scroll.listen(() => {
      const scrollPos = viewport[scrollDirection];
      if (prevScrollPos !== scrollPos) {
        send('SCROLL');
        debounceScrollEnd();
      }
      prevScrollPos = scrollPos;
    });
  }, [context.viewport, context.channels, isHorizontal, debounceScrollEnd]);
  return jsx(Presence, {
    present: forceMount || state !== 'hidden',
    children: jsx(ScrollAreaScrollbarVisible, {
      'data-state': state === 'hidden' ? 'hidden' : 'visible',
      ...scrollbarProps,
      ref: forwardedRef,
      onPointerEnter: composeEventHandlers(props.onPointerEnter, () => send('POINTER_ENTER')),
      onPointerLeave: composeEventHandlers(props.onPointerLeave, () => send('POINTER_LEAVE')),
    }),
  });
});

const ScrollAreaScrollbarAuto = React.forwardRef(function ScrollAreaScrollbarAuto(props, forwardedRef) {
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const { forceMount, ...scrollbarProps } = props;
  const [visible, setVisible] = React.useState(false);
  const isHorizontal = props.orientation === 'horizontal';
  const handleResize = useDebounceCallback(() => {
    const viewport = context.viewport;
    if (!viewport) return;
    const isOverflowX = viewport.offsetWidth < viewport.scrollWidth;
    const isOverflowY = viewport.offsetHeight < viewport.scrollHeight;
    setVisible(isHorizontal ? isOverflowX : isOverflowY);
  }, 10);
  useResize(context, context.viewport, handleResize);
  return jsx(Presence, {
    present: forceMount || visible,
    children: jsx(ScrollAreaScrollbarVisible, {
      'data-state': visible ? 'visible' : 'hidden',
      ...scrollbarProps,
      ref: forwardedRef,
    }),
  });
});

const ScrollAreaScrollbarVisible = React.forwardRef(function ScrollAreaScrollbarVisible(props, forwardedRef) {
  const { orientation = 'vertical', ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const pointerOffsetRef = React.useRef(0);
  const [sizes, setSizes] = React.useState({
    content: 0,
    viewport: 0,
    scrollbar: { size: 0, paddingStart: 0, paddingEnd: 0 },
  });
  const [thumbOffset, setThumbOffset] = React.useState(0);
  const thumbRatio = getThumbRatio(sizes.viewport, sizes.content);
  const isHorizontal = orientation === 'horizontal';
  const scrollPosition = isHorizontal ? 'scrollLeft' : 'scrollTop';
  const commonProps = {
    ...scrollbarProps,
    sizes,
    onSizesChange: setSizes,
    hasThumb: Boolean(thumbRatio > 0 && thumbRatio < 1),
    thumbTransform: isHorizontal
      ? `translate3d(${cssNumber(thumbOffset)}px, 0, 0)`
      : `translate3d(0, ${cssNumber(thumbOffset)}px, 0)`,
    onThumbPointerUp: () => (pointerOffsetRef.current = 0),
    onThumbPointerDown: (pointerPos) => (pointerOffsetRef.current = pointerPos),
    onThumbPositionChange: () => {
      const viewport = context.viewport;
      if (!viewport || !laidOut()) return;
      setThumbOffset(getThumbOffsetFromScroll(viewport[scrollPosition], sizes, isHorizontal ? context.dir : 'ltr'));
    },
    onWheelScroll: (scrollPos) => scrollViewport(context.viewport, scrollPosition, scrollPos),
    onDragScroll: (pointerPos) =>
      scrollViewport(
        context.viewport,
        scrollPosition,
        getScrollPositionFromPointer(pointerPos, pointerOffsetRef.current, sizes, isHorizontal ? context.dir : 'ltr'),
      ),
  };
  return isHorizontal
    ? jsx(ScrollAreaScrollbarX, { ...commonProps, ref: forwardedRef })
    : jsx(ScrollAreaScrollbarY, { ...commonProps, ref: forwardedRef });
});

/** The published `viewport.scrollTop = position` (or scrollLeft). */
function scrollViewport(viewport, scrollPosition, position) {
  if (!viewport) return;
  if (scrollPosition === 'scrollTop') viewport.scrollTo({ left: viewport.scrollLeft, top: position });
  else viewport.scrollTo({ left: position, top: viewport.scrollTop });
}

const ScrollAreaScrollbarX = React.forwardRef(function ScrollAreaScrollbarX(props, forwardedRef) {
  const { sizes, onSizesChange, ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const ref = React.useRef(null);
  const composeRefs = useComposedRefs(forwardedRef, ref, context.onScrollbarXChange);
  const thumbSize = getThumbSize(sizes);
  return jsx(ScrollAreaScrollbarImpl, {
    'data-orientation': 'horizontal',
    ...scrollbarProps,
    ref: composeRefs,
    sizes,
    thumbSize: { width: cssNumber(thumbSize) + 'px', height: 'auto' },
    style: {
      bottom: 0,
      left: context.dir === 'rtl' ? context.cornerWidth + 'px' : 0,
      right: context.dir === 'ltr' ? context.cornerWidth + 'px' : 0,
      '--radix-scroll-area-thumb-width': thumbSize + 'px',
      ...props.style,
    },
    onThumbPointerDown: (pointerPos) => props.onThumbPointerDown(pointerPos.x),
    onDragScroll: (pointerPos) => props.onDragScroll(pointerPos.x),
    onWheelScroll: (event, maxScrollPos) => {
      if (!context.viewport) return;
      const scrollPos = context.viewport.scrollLeft + event.deltaX;
      props.onWheelScroll(scrollPos);
      if (isScrollingWithinScrollbarBounds(scrollPos, maxScrollPos)) event.preventDefault();
    },
    onResize: () => {
      if (!ref.current || !context.viewport) return;
      onSizesChange({
        content: context.viewport.scrollWidth,
        viewport: context.viewport.offsetWidth,
        scrollbar: {
          size: ref.current.clientWidth,
          paddingStart: toInt(getComputedStyle(ref.current).paddingLeft),
          paddingEnd: toInt(getComputedStyle(ref.current).paddingRight),
        },
      });
    },
  });
});

const ScrollAreaScrollbarY = React.forwardRef(function ScrollAreaScrollbarY(props, forwardedRef) {
  const { sizes, onSizesChange, ...scrollbarProps } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, props.__scopeScrollArea);
  const ref = React.useRef(null);
  const composeRefs = useComposedRefs(forwardedRef, ref, context.onScrollbarYChange);
  const thumbSize = getThumbSize(sizes);
  return jsx(ScrollAreaScrollbarImpl, {
    'data-orientation': 'vertical',
    ...scrollbarProps,
    ref: composeRefs,
    sizes,
    thumbSize: { width: 'auto', height: cssNumber(thumbSize) + 'px' },
    style: {
      top: 0,
      right: context.dir === 'ltr' ? 0 : undefined,
      left: context.dir === 'rtl' ? 0 : undefined,
      bottom: context.cornerHeight + 'px',
      '--radix-scroll-area-thumb-height': thumbSize + 'px',
      ...props.style,
    },
    onThumbPointerDown: (pointerPos) => props.onThumbPointerDown(pointerPos.y),
    onDragScroll: (pointerPos) => props.onDragScroll(pointerPos.y),
    onWheelScroll: (event, maxScrollPos) => {
      if (!context.viewport) return;
      const scrollPos = context.viewport.scrollTop + event.deltaY;
      props.onWheelScroll(scrollPos);
      if (isScrollingWithinScrollbarBounds(scrollPos, maxScrollPos)) event.preventDefault();
    },
    onResize: () => {
      if (!ref.current || !context.viewport) return;
      onSizesChange({
        content: context.viewport.scrollHeight,
        viewport: context.viewport.offsetHeight,
        scrollbar: {
          size: ref.current.clientHeight,
          paddingStart: toInt(getComputedStyle(ref.current).paddingTop),
          paddingEnd: toInt(getComputedStyle(ref.current).paddingBottom),
        },
      });
    },
  });
});

const [ScrollbarProvider, useScrollbarContext] = createScrollAreaContext(SCROLLBAR_NAME);

const ScrollAreaScrollbarImpl = React.forwardRef(function ScrollAreaScrollbarImpl(props, forwardedRef) {
  const {
    __scopeScrollArea,
    sizes,
    hasThumb,
    thumbSize,
    thumbTransform,
    onThumbPointerUp,
    onThumbPointerDown,
    onThumbPositionChange,
    onDragScroll,
    onWheelScroll,
    onResize,
    ...scrollbarProps
  } = props;
  const context = useScrollAreaContext(SCROLLBAR_NAME, __scopeScrollArea);
  const [scrollbar, setScrollbar] = React.useState(null);
  const composeRefs = useComposedRefs(forwardedRef, setScrollbar);
  const rectRef = React.useRef(null);
  const maxScrollPos = sizes.content - sizes.viewport;
  const handleThumbPositionChange = useCallbackRef(onThumbPositionChange);
  const handleResize = useDebounceCallback(onResize, 10);
  function handleDragScroll(event) {
    if (!rectRef.current) return;
    onDragScroll({ x: event.clientX - rectRef.current.left, y: event.clientY - rectRef.current.top });
  }
  React.useEffect(handleThumbPositionChange, [sizes, handleThumbPositionChange]);
  useResize(context, scrollbar, handleResize);
  return jsx(ScrollbarProvider, {
    scope: __scopeScrollArea,
    scrollbar,
    hasThumb,
    thumbSize,
    thumbTransform,
    onThumbPointerUp: useCallbackRef(onThumbPointerUp),
    onThumbPositionChange: handleThumbPositionChange,
    onThumbPointerDown: useCallbackRef(onThumbPointerDown),
    children: jsx(Primitive.div, {
      ...scrollbarProps,
      ref: composeRefs,
      style: { position: 'absolute', ...scrollbarProps.style },
      onLayout: composeEventHandlers(props.onLayout, (event) => context.channels.resize.emit(event)),
      onWheel: WHEEL
        ? composeEventHandlers(props.onWheel, (event) => onWheelScroll(event, maxScrollPos))
        : props.onWheel,
      onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
        if (event.button !== 0) return;
        event.target.setPointerCapture(event.pointerId);
        rectRef.current = scrollbar.getBoundingClientRect();
        handleDragScroll(event);
      }),
      onPointerMove: composeEventHandlers(props.onPointerMove, handleDragScroll),
      onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
        const element = event.target;
        if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
        rectRef.current = null;
      }),
    }),
  });
});

const THUMB_NAME = 'ScrollAreaThumb';
export const ScrollAreaThumb = React.forwardRef(function ScrollAreaThumb(props, forwardedRef) {
  const { forceMount, ...thumbProps } = props;
  const scrollbarContext = useScrollbarContext(THUMB_NAME, props.__scopeScrollArea);
  return jsx(Presence, {
    present: forceMount || scrollbarContext.hasThumb,
    children: jsx(ScrollAreaThumbImpl, { ref: forwardedRef, ...thumbProps }),
  });
});

const ScrollAreaThumbImpl = React.forwardRef(function ScrollAreaThumbImpl(props, forwardedRef) {
  const { __scopeScrollArea, style, ...thumbProps } = props;
  const scrollAreaContext = useScrollAreaContext(THUMB_NAME, __scopeScrollArea);
  const scrollbarContext = useScrollbarContext(THUMB_NAME, __scopeScrollArea);
  const { onThumbPositionChange } = scrollbarContext;
  React.useEffect(() => {
    if (!scrollAreaContext.viewport) return;
    onThumbPositionChange();
    return scrollAreaContext.channels.scroll.listen(onThumbPositionChange);
  }, [scrollAreaContext.viewport, scrollAreaContext.channels, onThumbPositionChange]);
  return jsx(Primitive.div, {
    'data-state': scrollbarContext.hasThumb ? 'visible' : 'hidden',
    ...thumbProps,
    ref: forwardedRef,
    style: {
      ...scrollbarContext.thumbSize,
      transform: scrollbarContext.thumbTransform,
      ...style,
    },
    onPointerDownCapture: composeEventHandlers(props.onPointerDownCapture, (event) => {
      const thumbRect = event.target.getBoundingClientRect();
      scrollbarContext.onThumbPointerDown({ x: event.clientX - thumbRect.left, y: event.clientY - thumbRect.top });
    }),
    onPointerUp: composeEventHandlers(props.onPointerUp, scrollbarContext.onThumbPointerUp),
  });
});

const CORNER_NAME = 'ScrollAreaCorner';
export const ScrollAreaCorner = React.forwardRef(function ScrollAreaCorner(props, forwardedRef) {
  const context = useScrollAreaContext(CORNER_NAME, props.__scopeScrollArea);
  const hasBothScrollbarsVisible = Boolean(context.scrollbarX && context.scrollbarY);
  const hasCorner = context.type !== 'scroll' && hasBothScrollbarsVisible;
  return hasCorner ? jsx(ScrollAreaCornerImpl, { ...props, ref: forwardedRef }) : null;
});

const ScrollAreaCornerImpl = React.forwardRef(function ScrollAreaCornerImpl(props, forwardedRef) {
  const { __scopeScrollArea, ...cornerProps } = props;
  const context = useScrollAreaContext(CORNER_NAME, __scopeScrollArea);
  const [width, setWidth] = React.useState(0);
  const [height, setHeight] = React.useState(0);
  const hasSize = Boolean(width && height);
  const { onCornerWidthChange, onCornerHeightChange } = context;
  useResize(context, context.scrollbarX, () => {
    const next = context.scrollbarX?.offsetHeight || 0;
    onCornerHeightChange(next);
    setHeight(next);
  });
  useResize(context, context.scrollbarY, () => {
    const next = context.scrollbarY?.offsetWidth || 0;
    onCornerWidthChange(next);
    setWidth(next);
  });
  React.useEffect(
    () => () => {
      onCornerWidthChange(0);
      onCornerHeightChange(0);
    },
    [onCornerWidthChange, onCornerHeightChange],
  );
  return hasSize
    ? jsx(Primitive.div, {
        ...cornerProps,
        ref: forwardedRef,
        style: {
          width,
          height,
          position: 'absolute',
          right: context.dir === 'ltr' ? 0 : undefined,
          left: context.dir === 'rtl' ? 0 : undefined,
          bottom: 0,
          ...props.style,
        },
      })
    : null;
});

/** A number as CSS writes it: no exponent (checked-host.js reads plain decimals). */
const cssNumber = (n) => (Math.abs(n) < 1e-6 ? 0 : n);

const clamp = (value, [lo, hi]) => Math.min(hi, Math.max(lo, value));

function toInt(value) {
  return value ? parseInt(value, 10) : 0;
}

function getThumbRatio(viewportSize, contentSize) {
  const ratio = viewportSize / contentSize;
  return isNaN(ratio) ? 0 : ratio;
}

function getThumbSize(sizes) {
  const ratio = getThumbRatio(sizes.viewport, sizes.content);
  const scrollbarPadding = sizes.scrollbar.paddingStart + sizes.scrollbar.paddingEnd;
  return Math.max((sizes.scrollbar.size - scrollbarPadding) * ratio, 18);
}

function getScrollPositionFromPointer(pointerPos, pointerOffset, sizes, dir = 'ltr') {
  const thumbSizePx = getThumbSize(sizes);
  const offset = pointerOffset || thumbSizePx / 2;
  const thumbOffsetFromEnd = thumbSizePx - offset;
  const minPointerPos = sizes.scrollbar.paddingStart + offset;
  const maxPointerPos = sizes.scrollbar.size - sizes.scrollbar.paddingEnd - thumbOffsetFromEnd;
  const maxScrollPos = sizes.content - sizes.viewport;
  const scrollRange = dir === 'ltr' ? [0, maxScrollPos] : [maxScrollPos * -1, 0];
  return linearScale([minPointerPos, maxPointerPos], scrollRange)(pointerPos);
}

function getThumbOffsetFromScroll(scrollPos, sizes, dir = 'ltr') {
  const thumbSizePx = getThumbSize(sizes);
  const scrollbarPadding = sizes.scrollbar.paddingStart + sizes.scrollbar.paddingEnd;
  const scrollbar = sizes.scrollbar.size - scrollbarPadding;
  const maxScrollPos = sizes.content - sizes.viewport;
  const maxThumbPos = scrollbar - thumbSizePx;
  const scrollClampRange = dir === 'ltr' ? [0, maxScrollPos] : [maxScrollPos * -1, 0];
  return linearScale([0, maxScrollPos], [0, maxThumbPos])(clamp(scrollPos, scrollClampRange));
}

function linearScale(input, output) {
  return (value) => {
    if (input[0] === input[1] || output[0] === output[1]) return output[0];
    const ratio = (output[1] - output[0]) / (input[1] - input[0]);
    return output[0] + ratio * (value - input[0]);
  };
}

function isScrollingWithinScrollbarBounds(scrollPos, maxScrollPos) {
  return scrollPos > 0 && scrollPos < maxScrollPos;
}

function useDebounceCallback(callback, delay) {
  const handleCallback = useCallbackRef(callback);
  const debounceTimerRef = React.useRef(0);
  React.useEffect(() => () => clearTimeout(debounceTimerRef.current), []);
  return React.useCallback(() => {
    clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(handleCallback, delay);
  }, [handleCallback, delay]);
}

export {
  ScrollAreaContent as Content,
  ScrollAreaCorner as Corner,
  ScrollArea as Root,
  ScrollAreaScrollbar as Scrollbar,
  ScrollAreaThumb as Thumb,
  ScrollAreaViewport as Viewport,
  createScrollAreaScope,
};
