// react-remove-scroll on native targets. The published module blocks wheel and touch events on
// the document and reserves the scrollbar's width. Here the page is locked the way the core
// reads it: `overflow: hidden` on document.body while a lock is mounted. Pinch zoom, shards and
// the scrollbar gap do not exist on native, so those props are accepted and unused.
import { Children, cloneElement, forwardRef, useEffect } from 'react';
import { jsx } from 'react/jsx-runtime';

let locks = 0;
let previous = '';

export const RemoveScroll = forwardRef(function RemoveScroll(props, ref) {
  const {
    as: Container = 'div',
    enabled = true,
    forwardProps = false,
    children,
    className,
    removeScrollBar,
    allowPinchZoom,
    shards,
    sideCar,
    noRelative,
    noIsolation,
    inert,
    gapMode,
    ...rest
  } = props;
  useEffect(() => {
    if (!enabled) return;
    if (locks++ === 0) {
      previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--locks === 0) document.body.style.overflow = previous;
    };
  }, [enabled]);
  return forwardProps
    ? cloneElement(Children.only(children), { ...rest, ref })
    : jsx(Container, { ...rest, className, ref, children });
});
RemoveScroll.classNames = { fullWidth: 'width-before-scroll-bar', zeroRight: 'right-scroll-bar-position' };
