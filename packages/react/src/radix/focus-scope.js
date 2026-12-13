// @radix-ui/react-focus-scope on native targets. The published module traps focus with document
// listeners, a tree walker and a MutationObserver. Here a trapped scope is `aria-modal="true"`
// on its `role="dialog"` element, and the core does the rest: it moves focus in when the scope
// renders, keeps Tab inside and returns focus when the scope goes away. The auto-focus callbacks
// run as on the web. A trapped scope cannot keep the core from moving focus in, so a handler
// that prevents the default focuses its own element.
import { createContext, forwardRef, useContext, useEffect, useMemo, useState } from 'react';
import { jsx } from 'react/jsx-runtime';
import { Primitive } from '@radix-ui/react-primitive';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';

function autoFocusEvent(type, target) {
  let prevented = false;
  return {
    type,
    target,
    currentTarget: target,
    bubbles: false,
    cancelable: true,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}

export const FocusScope = forwardRef(function FocusScope(props, forwardedRef) {
  const {
    loop,
    trapped = false,
    branches,
    onMountAutoFocus: onMount,
    onUnmountAutoFocus: onUnmount,
    ...scopeProps
  } = props;
  const onMountAutoFocus = useCallbackRef(onMount);
  const onUnmountAutoFocus = useCallbackRef(onUnmount);
  const [container, setContainer] = useState(null);
  const composedRefs = useComposedRefs(forwardedRef, setContainer);
  useEffect(() => {
    if (!container) return;
    const previous = document.activeElement;
    if (!container.contains(previous)) {
      const event = autoFocusEvent('focusScope.autoFocusOnMount', container);
      onMountAutoFocus(event);
      if (!event.defaultPrevented && !trapped) {
        const firstTabbable =
          typeof globalThis.__bakeFirstTabbable === 'function' ? globalThis.__bakeFirstTabbable(container) : null;
        (firstTabbable ?? container).focus();
      }
    }
    return () => {
      setTimeout(() => {
        const event = autoFocusEvent('focusScope.autoFocusOnUnmount', container);
        onUnmountAutoFocus(event);
        if (!event.defaultPrevented && !trapped) previous?.focus();
      }, 0);
    };
    // `trapped` as it was when the scope mounted: Radix clears it while the exit animation runs.
  }, [container, onMountAutoFocus, onUnmountAutoFocus]);
  return jsx(Primitive.div, {
    tabIndex: -1,
    ...scopeProps,
    ...(trapped && { 'aria-modal': 'true' }),
    ref: composedRefs,
  });
});
export { FocusScope as Root };

const BranchContext = createContext(null);

export function FocusScopeBranchProvider({ registry, children }) {
  return registry ? jsx(BranchContext.Provider, { value: registry, children }) : children;
}

export function useFocusScopeBranchRegistry() {
  const [nodes, setNodes] = useState([]);
  const registry = useMemo(
    () => ({
      add: (node) => setNodes((prev) => (prev.includes(node) ? prev : [...prev, node])),
      remove: (node) => setNodes((prev) => prev.filter((current) => current !== node)),
    }),
    [],
  );
  return { nodes, registry };
}

export function useFocusScopeBranch(node) {
  const registry = useContext(BranchContext);
  useEffect(() => {
    if (!node || !registry) return;
    registry.add(node);
    return () => registry.remove(node);
  }, [node, registry]);
}
