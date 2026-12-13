import { useEffect, useRef } from 'octane';

// An element's rect ({ x, y, width, height } in viewport px) whenever it changes: `onLayout` on
// native targets (the core reports it after layout), a ResizeObserver on the web, where Octane's
// DOM renderer has no layout event. Spread the two props onto the element:
//   const r = useRect((rect) => ...);  <div ref={r.ref} onLayout={r.onLayout}>
export function useRect(onRect) {
  const ref = useRef(null);
  const latest = useRef(onRect);
  latest.current = onRect;
  useEffect(() => {
    if (import.meta.env.BAKE_TARGET === 'web') return observe(ref.current, latest);
  }, []);
  return { ref, onLayout: (e) => latest.current(e) };
}

function observe(el, latest) {
  if (import.meta.env.BAKE_TARGET !== 'web' || !el || typeof ResizeObserver === 'undefined') return undefined;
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
