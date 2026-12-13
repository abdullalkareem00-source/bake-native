// @radix-ui/react-portal on native targets: a portal renders after the screen, in the root of
// the same React tree. It mounts after the first commit, as the published module does, so a baked
// first frame never holds one. A portal of the first screen (a dialog that starts open) mounts on
// the frame after that screen reached the core: its content reads styles and focus as it mounts.
import { forwardRef, useLayoutEffect, useState } from 'react';
import { jsx } from 'react/jsx-runtime';
import { Primitive } from '@radix-ui/react-primitive';
import { createPortal } from '../dom.js';
import { laidOut } from './layout.js';

export const Portal = forwardRef(function Portal(props, forwardedRef) {
  const { container, ...portalProps } = props;
  const [mounted, setMounted] = useState(false);
  useLayoutEffect(() => {
    if (laidOut() && !globalThis.__bakeAdopting) return setMounted(true);
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (container) {
    throw new Error(
      'A portal `container` is not supported on native targets: a portal renders after the screen. Instead: remove the prop, or branch on import.meta.env.BAKE_TARGET.',
    );
  }
  return mounted ? createPortal(jsx(Primitive.div, { ...portalProps, ref: forwardedRef })) : null;
});
export { Portal as Root };
