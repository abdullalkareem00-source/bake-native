// `embla-carousel-react` (8.x) on native targets: implements `useEmblaCarousel` over BakeNative's
// element handles (`__bakeElementChildren`, `__bakeTranslate`, `getBoundingClientRect`,
// `addEventListener`) for horizontal (`axis: 'x'`) and vertical (`axis: 'y'`) carousels, swipe
// gestures, `scrollPrev`, `scrollNext`, `scrollTo`, `canScrollPrev`, `canScrollNext`,
// `selectedScrollSnap`, `previousScrollSnap`, `scrollSnapList`, `scrollProgress`, `reInit`,
// `destroy`, `on`/`off`/`emit`. Unsupported Embla options and plugins fail closed.
import * as React from 'react';

const KNOWN_OPTIONS = new Set([
  'active',
  'align',
  'axis',
  'breakpoints',
  'containScroll',
  'container',
  'direction',
  'dragFree',
  'dragThreshold',
  'duration',
  'inViewThreshold',
  'loop',
  'skipSnaps',
  'slides',
  'slidesToScroll',
  'startIndex',
  'watchDrag',
  'watchFocus',
  'watchResize',
  'watchSlides',
]);

const ALIGNS = new Set(['start', 'center', 'end']);
const CONTAIN_SCROLLS = new Set(['trimSnaps', 'keepSnaps', false]);
const EVENTS = new Set([
  'init',
  'reInit',
  'destroy',
  'select',
  'scroll',
  'settle',
  'resize',
  'slidesInView',
  'slidesChanged',
  'slideFocus',
  'pointerDown',
  'pointerUp',
]);

function unsupported(name, reason, instead) {
  throw new Error(
    `embla-carousel-react ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`,
  );
}

function validatePlugins(plugins) {
  if (plugins === undefined || plugins === null) return;
  if (!Array.isArray(plugins)) {
    unsupported('plugins', 'plugins must be an empty array or omitted', 'omit plugins on native targets');
  }
  if (plugins.length > 0) {
    unsupported(
      'plugins',
      'Embla plugins rely on browser DOM internals and are not supported on native targets',
      'drive autoplay or custom behavior via the Carousel api (scrollNext / scrollTo)',
    );
  }
}

function normalizeOptions(rawOptions) {
  const merged = { ...useEmblaCarousel.globalOptions, ...rawOptions };
  for (const key of Object.keys(merged)) {
    if (merged[key] === undefined) continue;
    if (!KNOWN_OPTIONS.has(key)) {
      unsupported(`option "${key}"`, 'unknown Embla option', 'pass only documented Embla options supported on native targets');
    }
  }
  const axis = merged.axis ?? 'x';
  if (axis !== 'x' && axis !== 'y') {
    unsupported(`axis="${axis}"`, 'axis must be "x" or "y"', 'pass axis="x" or axis="y"');
  }
  const align = merged.align ?? 'center';
  if (typeof align === 'function' || !ALIGNS.has(align)) {
    unsupported(
      `align=${typeof align === 'function' ? '<function>' : JSON.stringify(align)}`,
      'only "start", "center", and "end" alignments are supported on native targets',
      'pass align: "start" | "center" | "end"',
    );
  }
  const direction = merged.direction ?? 'ltr';
  if (direction !== 'ltr') {
    unsupported(
      `direction="${direction}"`,
      'RTL carousel layout is not supported across all native targets',
      'use direction="ltr" (the default)',
    );
  }
  const loop = merged.loop ?? false;
  if (typeof loop !== 'boolean') {
    unsupported('loop', 'loop must be a boolean', 'pass loop: true or false');
  }
  const active = merged.active ?? true;
  if (typeof active !== 'boolean') {
    unsupported('active', 'active must be a boolean', 'pass active: true or false');
  }
  const startIndex = merged.startIndex ?? 0;
  if (!Number.isInteger(startIndex) || startIndex < 0) {
    unsupported(`startIndex=${startIndex}`, 'startIndex must be a non-negative integer', 'pass a non-negative integer');
  }
  const slidesToScroll = merged.slidesToScroll ?? 1;
  if (slidesToScroll === 'auto' || !Number.isInteger(slidesToScroll) || slidesToScroll < 1) {
    unsupported(
      `slidesToScroll=${JSON.stringify(slidesToScroll)}`,
      'only positive integer slidesToScroll values are supported on native targets',
      'pass a positive integer (e.g. 1 or 2)',
    );
  }
  const containScroll = merged.containScroll === undefined ? 'trimSnaps' : merged.containScroll;
  if (!CONTAIN_SCROLLS.has(containScroll)) {
    unsupported(
      `containScroll=${JSON.stringify(containScroll)}`,
      'containScroll must be "trimSnaps", "keepSnaps", or false',
      'pass "trimSnaps", "keepSnaps", or false',
    );
  }
  if (merged.dragFree) {
    unsupported(
      'dragFree',
      'free-scroll momentum physics are not implemented on native targets',
      'omit dragFree to snap slide-by-slide',
    );
  }
  if (merged.breakpoints !== undefined && merged.breakpoints !== null && Object.keys(merged.breakpoints).length > 0) {
    unsupported(
      'breakpoints',
      'media-query breakpoints rely on window.matchMedia which is unavailable on native targets',
      'compute options from layout or remove breakpoints',
    );
  }
  if (merged.container !== undefined && merged.container !== null) {
    unsupported(
      'container',
      'custom container selectors/nodes are not supported on native targets',
      'keep the standard viewport > container > slides DOM structure',
    );
  }
  if (merged.slides !== undefined && merged.slides !== null) {
    unsupported(
      'slides',
      'custom slide selectors/nodes are not supported on native targets',
      'render slides as direct children of the carousel track container',
    );
  }
  const watchDrag = merged.watchDrag ?? true;
  if (typeof watchDrag === 'function') {
    unsupported(
      'watchDrag',
      'custom watchDrag callbacks are not supported on native targets',
      'pass watchDrag: true or false',
    );
  }
  if (typeof merged.watchResize === 'function') {
    unsupported(
      'watchResize',
      'custom watchResize callbacks rely on ResizeObserver which is unavailable on native targets',
      'omit watchResize or pass a boolean',
    );
  }
  if (typeof merged.watchSlides === 'function') {
    unsupported(
      'watchSlides',
      'custom watchSlides callbacks rely on MutationObserver which is unavailable on native targets',
      'omit watchSlides or pass a boolean',
    );
  }
  if (typeof merged.watchFocus === 'function') {
    unsupported(
      'watchFocus',
      'custom watchFocus callbacks are not supported on native targets',
      'omit watchFocus or pass a boolean',
    );
  }
  if (merged.inViewThreshold !== undefined && merged.inViewThreshold !== 0) {
    unsupported(
      'inViewThreshold',
      'IntersectionObserver-based inViewThreshold is not implemented on native targets',
      'omit inViewThreshold',
    );
  }
  const dragThreshold = merged.dragThreshold ?? 10;
  if (typeof dragThreshold !== 'number' || !Number.isFinite(dragThreshold) || dragThreshold < 0) {
    unsupported(
      `dragThreshold=${dragThreshold}`,
      'dragThreshold must be a non-negative finite number',
      'pass a non-negative number',
    );
  }
  const duration = merged.duration ?? 25;
  const skipSnaps = merged.skipSnaps ?? false;
  return {
    active,
    align,
    axis,
    containScroll,
    direction,
    dragThreshold,
    duration,
    loop,
    skipSnaps,
    slidesToScroll,
    startIndex,
    watchDrag: Boolean(watchDrag),
  };
}

function optionsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  for (const key of Object.keys(a)) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

function childrenOf(node) {
  if (!node) return [];
  if (typeof globalThis.__bakeElementChildren === 'function') {
    return globalThis.__bakeElementChildren(node);
  }
  if (Array.isArray(node.children)) return node.children;
  return [];
}

function translateNode(node, tx, ty) {
  if (!node) return false;
  if (typeof globalThis.__bakeTranslate === 'function') {
    return globalThis.__bakeTranslate(node, tx, ty);
  }
  if (typeof node.setTransform === 'function') {
    node.setTransform({ _pure: 1, _tx: tx, _ty: ty });
    return true;
  }
  return false;
}

function measureRect(node) {
  if (!node || typeof node.getBoundingClientRect !== 'function') return null;
  try {
    return node.getBoundingClientRect();
  } catch {
    return null;
  }
}

function createEmblaInstance(viewport, initialOptions) {
  let opts = initialOptions;
  let destroyed = false;
  const listeners = new Map();
  let selectedSnap = 0;
  let previousSnap = 0;
  let rafId = null;
  let dragStart = null;

  const containerNode = () => childrenOf(viewport)[0] ?? null;
  const slideNodes = () => childrenOf(containerNode());

  function snapCount() {
    const slides = slideNodes();
    if (!slides.length) return 0;
    return Math.ceil(slides.length / opts.slidesToScroll);
  }

  function clampSnap(index) {
    const count = snapCount();
    if (count === 0) return 0;
    if (opts.loop) return ((index % count) + count) % count;
    return Math.max(0, Math.min(count - 1, index));
  }

  function emitEvent(type) {
    const set = listeners.get(type);
    if (!set) return;
    for (const cb of [...set]) cb(api, type);
  }

  function applyTranslate(retryIfNoLayout) {
    if (destroyed || !opts.active) return;
    const container = containerNode();
    const slides = slideNodes();
    if (!container || slides.length === 0) return;

    const slideIndex = Math.min(slides.length - 1, selectedSnap * opts.slidesToScroll);
    const vpRect = measureRect(viewport);
    const containerRect = measureRect(container) ?? vpRect;
    const firstRect = measureRect(slides[0]);
    const targetRect = measureRect(slides[slideIndex]);

    if (!vpRect || !containerRect || !firstRect || !targetRect || (vpRect.width === 0 && vpRect.height === 0)) {
      if (retryIfNoLayout && typeof requestAnimationFrame === 'function' && !globalThis.__bakeBaking) {
        if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          applyTranslate(false);
        });
      }
      return;
    }

    const isY = opts.axis === 'y';
    // Difference from slide 0 cancels any existing container translation.
    const relPos = isY ? targetRect.top - firstRect.top : targetRect.left - firstRect.left;
    // Published Embla measures `viewSize` from the track container (`axis.measureSize(containerRect)`),
    // not the outer viewport, so `-ml-4` + `pl-4` basis-full slides align at 0.
    const viewSize = isY ? containerRect.height : containerRect.width;
    const slideSize = isY ? targetRect.height : targetRect.width;

    let offset = -relPos;
    if (opts.align === 'center') {
      offset += (viewSize - slideSize) / 2;
    } else if (opts.align === 'end') {
      offset += viewSize - slideSize;
    }

    if (isY) translateNode(container, 0, offset);
    else translateNode(container, offset, 0);
  }

  function scrollTo(index, _jump) {
    if (destroyed || !opts.active) return;
    const count = snapCount();
    if (count === 0) return;
    const next = clampSnap(index);
    const changed = next !== selectedSnap;
    previousSnap = selectedSnap;
    selectedSnap = next;
    applyTranslate(true);
    if (changed) {
      emitEvent('select');
      emitEvent('scroll');
      emitEvent('settle');
    }
  }

  function canScrollPrev() {
    if (destroyed || !opts.active) return false;
    const count = snapCount();
    if (count <= 1) return false;
    return opts.loop ? true : selectedSnap > 0;
  }

  function canScrollNext() {
    if (destroyed || !opts.active) return false;
    const count = snapCount();
    if (count <= 1) return false;
    return opts.loop ? true : selectedSnap < count - 1;
  }

  function onPointerDown(event) {
    if (destroyed || !opts.active || !opts.watchDrag) return;
    dragStart = opts.axis === 'y' ? event.clientY : event.clientX;
    emitEvent('pointerDown');
  }

  function onPointerUp(event) {
    if (dragStart === null) return;
    const end = opts.axis === 'y' ? event.clientY : event.clientX;
    const delta = end - dragStart;
    dragStart = null;
    emitEvent('pointerUp');
    const threshold = Math.max(opts.dragThreshold, 30);
    if (delta > threshold) api.scrollPrev();
    else if (delta < -threshold) api.scrollNext();
  }

  function onPointerCancel() {
    dragStart = null;
  }

  function attachListeners() {
    if (typeof viewport.addEventListener !== 'function') return;
    try {
      viewport.addEventListener('pointerdown', onPointerDown);
      viewport.addEventListener('pointerup', onPointerUp);
      viewport.addEventListener('pointercancel', onPointerCancel);
    } catch {
      // Ignore if test host does not support ref event listeners.
    }
  }

  function detachListeners() {
    if (typeof viewport.removeEventListener !== 'function') return;
    try {
      viewport.removeEventListener('pointerdown', onPointerDown);
      viewport.removeEventListener('pointerup', onPointerUp);
      viewport.removeEventListener('pointercancel', onPointerCancel);
    } catch {
      // Ignore on teardown.
    }
  }

  const api = {
    canScrollPrev,
    canScrollNext,
    containerNode,
    rootNode: () => viewport,
    slideNodes,
    selectedScrollSnap: () => selectedSnap,
    previousScrollSnap: () => previousSnap,
    scrollSnapList() {
      const count = snapCount();
      if (count === 0) return [];
      if (count === 1) return [0];
      return Array.from({ length: count }, (_, i) => i / (count - 1));
    },
    scrollProgress() {
      const count = snapCount();
      if (count <= 1) return 0;
      return selectedSnap / (count - 1);
    },
    slidesInView() {
      const slides = slideNodes();
      if (!slides.length) return [];
      const start = selectedSnap * opts.slidesToScroll;
      const end = Math.min(slides.length, start + opts.slidesToScroll);
      const result = [];
      for (let i = start; i < end; i++) result.push(i);
      return result;
    },
    slidesNotInView() {
      const slides = slideNodes();
      const inView = new Set(api.slidesInView());
      const result = [];
      for (let i = 0; i < slides.length; i++) if (!inView.has(i)) result.push(i);
      return result;
    },
    scrollPrev(jump) {
      if (!canScrollPrev()) return;
      scrollTo(selectedSnap - 1, jump);
    },
    scrollNext(jump) {
      if (!canScrollNext()) return;
      scrollTo(selectedSnap + 1, jump);
    },
    scrollTo,
    on(type, callback) {
      if (!EVENTS.has(type)) {
        unsupported(`event "${type}"`, 'unknown Embla event', 'subscribe to a documented Embla event');
      }
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(callback);
      return api;
    },
    off(type, callback) {
      listeners.get(type)?.delete(callback);
      return api;
    },
    emit(type) {
      emitEvent(type);
      return api;
    },
    plugins: () => ({}),
    internalEngine() {
      unsupported(
        'internalEngine()',
        'Embla DOM engine internals are not exposed on native targets',
        'use the public EmblaCarouselType methods',
      );
    },
    reInit(nextRawOptions, nextPlugins) {
      if (destroyed) return;
      validatePlugins(nextPlugins);
      if (nextRawOptions !== undefined) {
        opts = normalizeOptions(nextRawOptions);
      }
      selectedSnap = clampSnap(opts.startIndex);
      previousSnap = selectedSnap;
      applyTranslate(true);
      emitEvent('reInit');
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId != null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      detachListeners();
      emitEvent('destroy');
      listeners.clear();
    },
  };

  selectedSnap = clampSnap(opts.startIndex);
  previousSnap = selectedSnap;
  attachListeners();
  applyTranslate(true);
  emitEvent('init');
  return api;
}

function useEmblaCarousel(options, plugins) {
  validatePlugins(plugins);
  const normalized = normalizeOptions(options);

  const viewportRefObj = React.useRef(null);
  const [api, setApi] = React.useState(undefined);
  const optionsRef = React.useRef(normalized);
  const apiRef = React.useRef(undefined);

  // Sync ref and reInit only when options change by value.
  const optionsChanged = !optionsEqual(optionsRef.current, normalized);
  if (optionsChanged) {
    optionsRef.current = normalized;
  }

  React.useEffect(() => {
    return () => {
      if (apiRef.current) {
        apiRef.current.destroy();
        apiRef.current = undefined;
      }
      viewportRefObj.current = null;
    };
  }, []);

  React.useEffect(() => {
    if (!optionsChanged || !apiRef.current) return;
    apiRef.current.reInit(optionsRef.current);
  }, [optionsChanged]);

  const viewportRef = React.useCallback((node) => {
    const next = node ?? null;
    if (viewportRefObj.current === next) return;
    if (apiRef.current) {
      apiRef.current.destroy();
      apiRef.current = undefined;
    }
    viewportRefObj.current = next;
    if (!next || globalThis.__bakeBaking) {
      setApi(undefined);
      return;
    }
    const instance = createEmblaInstance(next, optionsRef.current);
    apiRef.current = instance;
    setApi(instance);
  }, []);

  return [viewportRef, api];
}

useEmblaCarousel.globalOptions = undefined;

export default useEmblaCarousel;
