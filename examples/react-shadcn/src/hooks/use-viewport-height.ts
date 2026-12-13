import { useEffect, useState } from 'react';

// Keep dialog and sheet actions within reach while the soft keyboard is open.
export function useViewportHeight() {
  const [viewport, setViewport] = useState<number>();
  useEffect(() => {
    const target = globalThis.visualViewport;
    if (!target) return;
    // Leave positioning to the dialog's CSS until the keyboard reduces the visible area.
    const fullHeight = target.height;
    const resize = () => setViewport(target.height < fullHeight ? target.height : undefined);
    target.addEventListener('resize', resize);
    return () => target.removeEventListener('resize', resize);
  }, []);
  return viewport;
}
