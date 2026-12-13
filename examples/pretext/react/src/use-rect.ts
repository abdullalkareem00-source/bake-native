import { useEffect, useRef } from 'react';

/** An element's rect in viewport px. */
export type Rect = { x: number; y: number; width: number; height: number };

const WEB = import.meta.env.BAKE_TARGET === 'web';

// The React version of examples/pretext's use-rect.tsrx: an element's rect whenever it changes,
// BakeNative's `onLayout` on native targets (the core reports it after layout), a ResizeObserver on
// the web (React DOM has no layout event). Put both on the element, as attributes: bake build
// reads the events a bundle listens to from them (a spread hides them):
//   const r = useRect((rect) => ...);  <div ref={r.ref} onLayout={r.onLayout}>
export function useRect(onRect: (rect: Rect) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onRect);
  latest.current = onRect;
  useEffect(() => {
    if (WEB) return observe(ref.current, latest);
  }, []);
  return { ref, onLayout: WEB ? undefined : (e: Rect) => latest.current(e) };
}

function observe(el: HTMLDivElement | null, latest: { current: (rect: Rect) => void }) {
  if (!WEB || !el || typeof ResizeObserver === 'undefined') return undefined;
  const send = () => {
    const r = el.getBoundingClientRect();
    latest.current({ x: r.left, y: r.top, width: r.width, height: r.height });
  };
  const observer = new ResizeObserver(send);
  observer.observe(el);
  window.addEventListener('resize', send);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', send);
  };
}
