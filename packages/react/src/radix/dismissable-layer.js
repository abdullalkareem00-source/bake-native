// @radix-ui/react-dismissable-layer on native targets. The published module listens on the
// document for keys, pointers and focus. The native document dispatches `pointerdown` (the stage
// above the root, @bake-native/core document-pointer.js) and no keys or focus events, so:
//   Escape    a close request (Escape, Android's Back): each layer is a CloseWatcher, so the
//             newest layer hears it first wherever the focus is, as the published document
//             listener does (from a menu's submenu trigger it reaches the submenu, which is
//             portalled elsewhere). `onEscapeKeyDown` gets a keydown-like event; the watcher
//             stays until the layer goes. Where the host has no CloseWatcher, a keydown that
//             bubbles to any layer goes to the highest layer.
//   outside   the document's pointerdown, as published: registered on the turn after the layer
//             mounts, a press is outside unless it went down in the layer's React tree (its
//             `onPointerDownCapture`, which also has the host send the press inside the layer)
//             or in a branch. A press the layer defers (`deferPointerDownOutside`: touch and the
//             primary button) is reported when it ends on a surface its owner registered (a
//             dialog's overlay); the published module waits for the document's `click`, which
//             the native document does not dispatch.
//   light dismiss  the core closed the layer's top-layer content (a Popper's `popover="auto"`
//             wrapper) for a press outside it or Escape / Back: reported as an interaction
//             outside (`onInteractOutside`, `detail.originalEvent.type` 'lightdismiss'), then
//             `onDismiss` unless prevented (the Popper shows its content again). A layer with
//             such content leaves outside presses to the light dismiss.
// Focus leaving a layer is not reported.
// `disableOutsidePointerEvents` works as published: `pointer-events: none` on document.body,
// `auto` on the layers above it.
import { createContext, forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { jsx } from 'react/jsx-runtime';
import { composeEventHandlers } from '@radix-ui/primitive';
import { Primitive } from '@radix-ui/react-primitive';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';

const DismissableLayerContext = createContext({
  layers: new Set(),
  layersWithOutsidePointerEventsDisabled: new Set(),
  branches: new Set(),
  // node -> its handler for a press on a registered surface
  outsideHandlers: new Map(),
  // node -> its Escape handler
  escapeHandlers: new Map(),
  // re-render every layer when the stack changes
  subscribers: new Set(),
});
let originalBodyPointerEvents;
// Keydowns already sent to the highest layer.
const escaped = new WeakSet();
// The light dismiss of the layer a Popper's content belongs to (radix/popper.js), and the
// registration of that content: { dismiss, register }.
const LightDismissContext = createContext(null);
// Marks a press as inside the enclosing layer and every layer above it in the React tree.
const InsideContext = createContext(null);
/** The enclosing layer's light-dismiss handler, for content the core shows in the top layer:
 *  returns false when the layer's consumer prevented it. The layer then leaves presses outside it
 *  to that light dismiss. Null outside a layer. */
export function useLightDismiss() {
  const context = useContext(LightDismissContext);
  const register = context?.register;
  useLayoutEffect(() => register?.(), [register]);
  return context?.dismiss ?? null;
}

function outsideEvent(type, original) {
  let prevented = false;
  return {
    type,
    target: original.target,
    currentTarget: original.target,
    bubbles: false,
    cancelable: true,
    detail: { originalEvent: original },
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}

/** The Escape keydown a close request stands for. */
function escapeEvent(node) {
  let prevented = false;
  return {
    type: 'keydown',
    key: 'Escape',
    code: 'Escape',
    target: node,
    currentTarget: node,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {},
  };
}

export const DismissableLayer = forwardRef(function DismissableLayer(props, forwardedRef) {
  const {
    disableOutsidePointerEvents = false,
    deferPointerDownOutside = false,
    onEscapeKeyDown,
    onPointerDownOutside,
    onFocusOutside,
    onInteractOutside,
    onDismiss,
    ...layerProps
  } = props;
  const context = useContext(DismissableLayerContext);
  const [node, setNode] = useState(null);
  const [, force] = useState({});
  const composedRefs = useComposedRefs(forwardedRef, setNode);
  const layers = [...context.layers];
  const highestDisabled = [...context.layersWithOutsidePointerEventsDisabled].at(-1);
  const index = node ? layers.indexOf(node) : -1;
  const bodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0;
  const pointerEventsEnabled = index >= (highestDisabled ? layers.indexOf(highestDisabled) : -1);

  const handleEscape = useCallbackRef((event) => {
    onEscapeKeyDown?.(event);
    if (!event.defaultPrevented && onDismiss) {
      event.preventDefault();
      onDismiss();
    }
  });
  const handleKeyDown = (event) => {
    // Once per keydown, however many layers it bubbles through.
    if (event.key !== 'Escape' || escaped.has(event)) return;
    escaped.add(event);
    context.escapeHandlers.get([...context.layers].at(-1))?.(event);
  };
  // A press outside: the document's pointerdown (`ended` false), or one the layer defers once it
  // ended on a registered surface (`ended` true). Outside every layer that does not contain it.
  const handleOutside = useCallbackRef((original, ended) => {
    if (ended !== (deferPointerDownOutside && original.button === 0)) return;
    const target = original.target;
    if (
      !pointerEventsEnabled ||
      node.contains(target) ||
      [...context.branches].some((branch) => branch.contains(target))
    )
      return;
    const event = outsideEvent('dismissableLayer.pointerDownOutside', original);
    onPointerDownOutside?.(event);
    onInteractOutside?.(event);
    if (!event.defaultPrevented) onDismiss?.();
  });

  // The press went down in this layer's React tree (a portalled child layer's too), as published.
  const insideRef = useRef(false);
  const parentInside = useContext(InsideContext);
  const markInside = useCallback(() => {
    insideRef.current = true;
    parentInside?.();
  }, [parentInside]);
  // Top-layer content (a Popper) whose light dismiss reports presses outside the layer.
  const topLayerRef = useRef(0);
  const registerTopLayer = useCallback(() => {
    topLayerRef.current++;
    return () => {
      topLayerRef.current--;
    };
  }, []);
  const handlePointerDown = useCallbackRef((event) => {
    const inside = insideRef.current;
    insideRef.current = false;
    if (!inside && topLayerRef.current === 0) handleOutside(event, false);
  });
  // On the next turn, as published: the press that mounted the layer is not outside it.
  useEffect(() => {
    if (!node) return;
    const timer = setTimeout(() => document.addEventListener('pointerdown', handlePointerDown), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [node, handlePointerDown]);

  useEffect(() => {
    if (!node) return;
    if (disableOutsidePointerEvents) {
      if (context.layersWithOutsidePointerEventsDisabled.size === 0) {
        originalBodyPointerEvents = document.body.style.pointerEvents;
        document.body.style.pointerEvents = 'none';
      }
      context.layersWithOutsidePointerEventsDisabled.add(node);
    }
    context.layers.add(node);
    context.outsideHandlers.set(node, handleOutside);
    context.escapeHandlers.set(node, handleEscape);
    for (const update of context.subscribers) update({});
    return () => {
      if (disableOutsidePointerEvents) {
        context.layersWithOutsidePointerEventsDisabled.delete(node);
        if (context.layersWithOutsidePointerEventsDisabled.size === 0)
          document.body.style.pointerEvents = originalBodyPointerEvents;
      }
    };
  }, [node, disableOutsidePointerEvents, context, handleOutside, handleEscape]);
  // Removed from the stack only when the layer goes away, so a change of
  // `disableOutsidePointerEvents` keeps its place (as published).
  useEffect(
    () => () => {
      if (!node) return;
      context.layers.delete(node);
      context.layersWithOutsidePointerEventsDisabled.delete(node);
      context.outsideHandlers.delete(node);
      context.escapeHandlers.delete(node);
      for (const update of context.subscribers) update({});
    },
    [node, context],
  );
  // Escape and Back are close requests (see the header).
  useEffect(() => {
    if (!node || typeof globalThis.CloseWatcher !== 'function') return;
    const watcher = new globalThis.CloseWatcher();
    watcher.oncancel = (request) => {
      request.preventDefault();
      handleEscape(escapeEvent(node));
    };
    return () => watcher.destroy();
  }, [node, handleEscape]);
  useEffect(() => {
    context.subscribers.add(force);
    return () => {
      context.subscribers.delete(force);
    };
  }, [context]);

  const handleLightDismiss = useCallbackRef(() => {
    const event = outsideEvent('dismissableLayer.interactOutside', { type: 'lightdismiss', target: null });
    onInteractOutside?.(event);
    if (event.defaultPrevented) return false;
    onDismiss?.();
    return true;
  });

  const lightDismiss = useMemo(() => ({ dismiss: handleLightDismiss, register: registerTopLayer }), [handleLightDismiss, registerTopLayer]);
  const pointerEvents = bodyPointerEventsDisabled ? (pointerEventsEnabled ? 'auto' : 'none') : undefined;
  return jsx(LightDismissContext.Provider, {
    value: lightDismiss,
    children: jsx(InsideContext.Provider, {
      value: markInside,
      children: jsx(Primitive.div, {
        ...layerProps,
        ref: composedRefs,
        ...((pointerEvents || props.style) && { style: { ...(pointerEvents && { pointerEvents }), ...props.style } }),
        onKeyDown: composeEventHandlers(props.onKeyDown, handleKeyDown),
        onPointerDownCapture: composeEventHandlers(props.onPointerDownCapture, markInside),
      }),
    }),
  });
});
export { DismissableLayer as Root };

// The no-op capture listener has the host send a press inside the branch to an element in it (a
// host sends a press to the nearest element with pointer listeners), so `contains` sees it.
const pressInBranch = () => {};
export const DismissableLayerBranch = forwardRef(function DismissableLayerBranch(props, forwardedRef) {
  const context = useContext(DismissableLayerContext);
  const ref = useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    context.branches.add(node);
    return () => {
      context.branches.delete(node);
    };
  }, [context.branches]);
  return jsx(Primitive.div, {
    ...props,
    ref: composedRefs,
    onPointerDownCapture: composeEventHandlers(props.onPointerDownCapture, pressInBranch),
  });
});
export { DismissableLayerBranch as Branch };

/** A ref for an element outside a layer that belongs to its dismiss affordance (a dialog's
 *  overlay): a press a layer defers is reported when it ends there. */
export function useDismissableLayerSurface() {
  const context = useContext(DismissableLayerContext);
  const [node, setNode] = useState(null);
  useEffect(() => {
    if (!node) return;
    // The pointerdown of a press that has not ended (the document's listener reports the press
    // itself to a layer that does not defer it).
    let pressed = null;
    const down = (event) => {
      pressed = event;
    };
    const up = () => {
      const start = pressed;
      pressed = null;
      if (start) for (const handler of [...context.outsideHandlers.values()]) handler(start, true);
    };
    const cancel = () => {
      pressed = null;
    };
    node.addEventListener('pointerdown', down);
    node.addEventListener('pointerup', up);
    node.addEventListener('pointercancel', cancel);
    return () => {
      node.removeEventListener('pointerdown', down);
      node.removeEventListener('pointerup', up);
      node.removeEventListener('pointercancel', cancel);
    };
  }, [node, context]);
  return setNode;
}
