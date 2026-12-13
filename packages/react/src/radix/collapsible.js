// @radix-ui/react-collapsible on native targets: the published root, trigger and content on
// Presence (presence.js), with the content's two `element.style` writes made through React.
// - The published content measures its size with `getBoundingClientRect()` in a layout effect and
//   publishes it as `--radix-collapsible-content-height` / `-width` (the accordion's keyframes
//   animate to it). Native element handles have no `style`: the size goes into the state and
//   reaches the host through the `style` prop. On the first screen (no layout before the first
//   commit) it is measured on the frame after.
// - The published content that is open when it mounts writes `animation-name: none` and
//   `transition-duration: 0s` on its element, so it does not animate in on mount, and gives the
//   element its own values back at its first open or close after the first frame. Here the same
//   two declarations go through the `style` prop for that time (checked-host.js allows exactly
//   these values).
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { Primitive } from '@radix-ui/react-primitive';
import { Presence } from '@radix-ui/react-presence';
import { useId } from '@radix-ui/react-id';
import { jsx } from 'react/jsx-runtime';
import { laidOut } from './layout.js';

const COLLAPSIBLE_NAME = 'Collapsible';
const [createCollapsibleContext, createCollapsibleScope] = createContextScope(COLLAPSIBLE_NAME);
const [CollapsibleProvider, useCollapsibleContext] = createCollapsibleContext(COLLAPSIBLE_NAME);

export const Collapsible = React.forwardRef(function Collapsible(props, forwardedRef) {
  const { __scopeCollapsible, open: openProp, defaultOpen, disabled, onOpenChange, ...collapsibleProps } = props;
  const [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? false,
    onChange: onOpenChange,
    caller: COLLAPSIBLE_NAME,
  });
  return jsx(CollapsibleProvider, {
    scope: __scopeCollapsible,
    disabled,
    contentId: useId(),
    open,
    onOpenToggle: React.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
    children: jsx(Primitive.div, {
      'data-state': getState(open),
      'data-disabled': disabled ? '' : undefined,
      ...collapsibleProps,
      ref: forwardedRef,
    }),
  });
});

const TRIGGER_NAME = 'CollapsibleTrigger';
export const CollapsibleTrigger = React.forwardRef(function CollapsibleTrigger(props, forwardedRef) {
  const { __scopeCollapsible, ...triggerProps } = props;
  const context = useCollapsibleContext(TRIGGER_NAME, __scopeCollapsible);
  return jsx(Primitive.button, {
    type: 'button',
    'aria-controls': context.open ? context.contentId : undefined,
    'aria-expanded': context.open || false,
    'data-state': getState(context.open),
    'data-disabled': context.disabled ? '' : undefined,
    disabled: context.disabled,
    ...triggerProps,
    ref: forwardedRef,
    onClick: composeEventHandlers(props.onClick, context.onOpenToggle),
  });
});

const CONTENT_NAME = 'CollapsibleContent';
export const CollapsibleContent = React.forwardRef(function CollapsibleContent(props, forwardedRef) {
  const { forceMount, ...contentProps } = props;
  const context = useCollapsibleContext(CONTENT_NAME, props.__scopeCollapsible);
  return jsx(Presence, {
    present: forceMount || context.open,
    children: ({ present }) => jsx(CollapsibleContentImpl, { ...contentProps, ref: forwardedRef, present }),
  });
});

/** The border box of `node`, or null before the first commit reached the core. */
function measure(node) {
  try {
    const rect = node.getBoundingClientRect();
    return { height: rect.height, width: rect.width };
  } catch (error) {
    if (error?.code === 'E_NO_LAYOUT') return null;
    throw error;
  }
}

const CollapsibleContentImpl = React.forwardRef(function CollapsibleContentImpl(props, forwardedRef) {
  const { __scopeCollapsible, present, children, ...contentProps } = props;
  const context = useCollapsibleContext(CONTENT_NAME, __scopeCollapsible);
  const [isPresent, setIsPresent] = React.useState(present);
  const [size, setSize] = React.useState(null);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  const isOpen = context.open || isPresent;
  // Open at mount: no animation until the first open or close after the first frame.
  const isMountAnimationPreventedRef = React.useRef(isOpen);
  const [still, setStill] = React.useState(isOpen);
  const [shown, setShown] = React.useState({ open: context.open, present });
  if (shown.open !== context.open || shown.present !== present) {
    setShown({ open: context.open, present });
    if (still && !isMountAnimationPreventedRef.current) setStill(false);
  }

  React.useEffect(() => {
    const rAF = requestAnimationFrame(() => (isMountAnimationPreventedRef.current = false));
    return () => cancelAnimationFrame(rAF);
  }, []);

  React.useLayoutEffect(() => {
    setIsPresent(present);
    // Retain the expanded size through the exit animation. Clear it once hidden so a
    // child sized with this variable cannot constrain the next intrinsic measurement.
    if (!context.open) {
      if (!present) setSize(null);
      return;
    }
    const node = ref.current;
    if (!node) return;
    const update = (next) => setSize((was) => (was?.height === next.height && was.width === next.width ? was : next));
    const box = laidOut() ? measure(node) : null;
    if (box) update(box);
    if (box) return;
    const frame = requestAnimationFrame(() => {
      const later = ref.current && measure(ref.current);
      if (later) update(later);
    });
    return () => cancelAnimationFrame(frame);
  }, [context.open, present]);

  return jsx(Primitive.div, {
    'data-state': getState(context.open),
    'data-disabled': context.disabled ? '' : undefined,
    id: context.contentId,
    hidden: !isOpen,
    ...contentProps,
    ref: composedRefs,
    style: {
      '--radix-collapsible-content-height': size?.height ? `${size.height}px` : undefined,
      '--radix-collapsible-content-width': size?.width ? `${size.width}px` : undefined,
      ...(still || (context.open && !size) ? { animationName: 'none', transitionDuration: '0s' } : undefined),
      ...props.style,
    },
    children: isOpen && children,
  });
});

function getState(open) {
  return open ? 'open' : 'closed';
}

export {
  CollapsibleContent as Content,
  Collapsible as Root,
  CollapsibleTrigger as Trigger,
  createCollapsibleScope,
};
