// @radix-ui/react-presence on native targets: the published state machine (a child stays mounted
// until its exit animation ends), reading the animation from element handles. The published
// module also reaches for `window`, `CSS.escape` and the element's inline style.
// Native cores deliver `animationend` only (addEventListener throws E_UNSUPPORTED for
// `animationstart` and `animationcancel`): the animation a state starts with is read when the state
// changes, and an exit animation that is taken away (the web's `animationcancel`) is seen on the
// next render or frame, when the element no longer runs it.
import { Children, cloneElement, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { laidOut } from './layout.js';

const MACHINE = {
  mounted: { UNMOUNT: 'unmounted', ANIMATION_OUT: 'unmountSuspended' },
  unmountSuspended: { MOUNT: 'mounted', ANIMATION_END: 'unmounted' },
  unmounted: { MOUNT: 'mounted' },
};
const transition = (state, event) => MACHINE[state][event] ?? state;
const animationName = (node) => (node ? getComputedStyle(node).animationName || 'none' : 'none');

function usePresence(present) {
  const [node, setNode] = useState(null);
  const nodeRef = useRef(null);
  const previousPresent = useRef(present);
  const previousAnimation = useRef('none');
  const mountAnimation = useRef(undefined);
  const waiting = useRef(0);
  const [state, send] = useReducer(transition, present ? 'mounted' : 'unmounted');

  useEffect(() => {
    if (state === 'mounted') {
      previousAnimation.current = mountAnimation.current ?? animationName(nodeRef.current);
      mountAnimation.current = undefined;
    } else {
      previousAnimation.current = 'none';
    }
  }, [state]);

  useLayoutEffect(() => {
    const wasPresent = previousPresent.current;
    if (wasPresent === present) return;
    previousPresent.current = present;
    const current = animationName(nodeRef.current);
    if (present) {
      mountAnimation.current = current;
      send('MOUNT');
    } else if (current === 'none' || getComputedStyle(nodeRef.current).display === 'none') {
      send('UNMOUNT');
    } else {
      // An exit animation is one the element was not already running.
      send(wasPresent && previousAnimation.current !== current ? 'ANIMATION_OUT' : 'UNMOUNT');
    }
  }, [present]);

  useLayoutEffect(() => {
    if (!node) {
      send('ANIMATION_END');
      return;
    }
    const end = (event) => {
      if (event.target === node && animationName(node).includes(event.animationName)) send('ANIMATION_END');
    };
    node.addEventListener('animationend', end);
    return () => node.removeEventListener('animationend', end);
  }, [node]);

  // The web's `animationcancel`: an exit animation the element stopped running ends the wait.
  useLayoutEffect(() => {
    if (state !== 'unmountSuspended') return;
    const check = () => {
      if (animationName(nodeRef.current) === 'none') send('ANIMATION_END');
    };
    check();
    const frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  });

  return {
    isPresent: state !== 'unmounted',
    ref: useCallback((next) => {
      nodeRef.current = next;
      if (waiting.current) cancelAnimationFrame(waiting.current);
      waiting.current = 0;
      if (next && !laidOut()) {
        // On the first screen: nothing animates before it reached the core, and the element
        // takes listeners on the frame after.
        mountAnimation.current = 'none';
        waiting.current = requestAnimationFrame(() => {
          if (nodeRef.current === next) setNode(next);
        });
        return;
      }
      if (next) mountAnimation.current = animationName(next);
      setNode(next);
    }, []),
  };
}

function setRef(ref, value) {
  if (typeof ref === 'function') return ref(value);
  if (ref != null) ref.current = value;
}

export function Presence({ present, children }) {
  const presence = usePresence(present);
  const forceMount = typeof children === 'function';
  const child = forceMount ? children({ present: presence.isPresent }) : Children.only(children);
  // React 19 passes ref as a prop.
  const childRef = useRef(null);
  childRef.current = child.props.ref ?? child.ref;
  const ref = useCallback(
    (node) => {
      const cleanup = setRef(childRef.current, node);
      presence.ref(node);
      if (typeof cleanup === 'function')
        return () => {
          cleanup();
          presence.ref(null);
        };
    },
    [presence.ref],
  );
  return forceMount || presence.isPresent ? cloneElement(child, { ref }) : null;
}
export { Presence as Root };
