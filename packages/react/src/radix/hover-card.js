// @radix-ui/react-hover-card on native targets: the published open / close delays, trigger and
// content, on the native Popper (radix/popper.js). The published module reaches for the document
// to keep a text selection inside the card (body `user-select`, a document pointerup and
// getSelection) and walks the content with a TreeWalker to take its links out of the tab order.
// Native targets have neither: a press on the content keeps it open until the press ends on the
// content (its own pointerup / pointercancel) or the pointer leaves it, and the content's links
// stay in the tab order. The trigger's touchstart (which keeps a tap from opening the card
// through focus) is a touch pointerdown whose focus the trigger skips.
import * as React from 'react';
import { jsx } from 'react/jsx-runtime';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import * as PopperPrimitive from '@radix-ui/react-popper';
import { createPopperScope } from '@radix-ui/react-popper';
import { Portal as PortalPrimitive } from '@radix-ui/react-portal';
import { Presence } from '@radix-ui/react-presence';
import { Primitive } from '@radix-ui/react-primitive';
import { DismissableLayer } from '@radix-ui/react-dismissable-layer';
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope';

const HOVERCARD_NAME = 'HoverCard';
const [createHoverCardContext, createHoverCardScope] = createContextScope(HOVERCARD_NAME, [createPopperScope]);
export { createHoverCardScope };
const usePopperScope = createPopperScope();
const [HoverCardProvider, useHoverCardContext] = createHoverCardContext(HOVERCARD_NAME);

export const HoverCard = (props) => {
  const {
    __scopeHoverCard,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    openDelay = 700,
    closeDelay = 300,
  } = props;
  const popperScope = usePopperScope(__scopeHoverCard);
  const openTimerRef = React.useRef(0);
  const closeTimerRef = React.useRef(0);
  const isPointerDownOnContentRef = React.useRef(false);
  const [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? false,
    onChange: onOpenChange,
    caller: HOVERCARD_NAME,
  });
  const handleOpen = React.useCallback(() => {
    clearTimeout(closeTimerRef.current);
    openTimerRef.current = setTimeout(() => setOpen(true), openDelay);
  }, [openDelay, setOpen]);
  const handleClose = React.useCallback(() => {
    clearTimeout(openTimerRef.current);
    if (!isPointerDownOnContentRef.current) {
      closeTimerRef.current = setTimeout(() => setOpen(false), closeDelay);
    }
  }, [closeDelay, setOpen]);
  const handleDismiss = React.useCallback(() => setOpen(false), [setOpen]);
  React.useEffect(
    () => () => {
      clearTimeout(openTimerRef.current);
      clearTimeout(closeTimerRef.current);
    },
    [],
  );
  return jsx(HoverCardProvider, {
    scope: __scopeHoverCard,
    open,
    onOpenChange: setOpen,
    onOpen: handleOpen,
    onClose: handleClose,
    onDismiss: handleDismiss,
    isPointerDownOnContentRef,
    children: jsx(PopperPrimitive.Root, { ...popperScope, children }),
  });
};

const TRIGGER_NAME = 'HoverCardTrigger';
export const HoverCardTrigger = React.forwardRef(function HoverCardTrigger(props, forwardedRef) {
  const { __scopeHoverCard, ...triggerProps } = props;
  const context = useHoverCardContext(TRIGGER_NAME, __scopeHoverCard);
  const popperScope = usePopperScope(__scopeHoverCard);
  // The published trigger prevents touchstart so a tap does not open the card through focus.
  // Native targets deliver no touch events: a touch press is remembered and its focus skipped.
  const touchPressRef = React.useRef(false);
  if (props.onTouchStart !== undefined)
    throw new Error(
      `${TRIGGER_NAME}: \`onTouchStart\` is not supported on native targets: touch events are not delivered. Instead: onPointerDown (event.pointerType is "touch").`,
    );
  return jsx(PopperPrimitive.Anchor, {
    asChild: true,
    ...popperScope,
    children: jsx(Primitive.a, {
      'data-state': context.open ? 'open' : 'closed',
      ...triggerProps,
      ref: forwardedRef,
      onPointerEnter: composeEventHandlers(props.onPointerEnter, excludeTouch(context.onOpen)),
      onPointerLeave: composeEventHandlers(props.onPointerLeave, excludeTouch(context.onClose)),
      onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
        touchPressRef.current = event.pointerType === 'touch';
      }),
      onFocus: composeEventHandlers(props.onFocus, () => {
        if (touchPressRef.current) touchPressRef.current = false;
        else context.onOpen();
      }),
      onBlur: composeEventHandlers(props.onBlur, context.onClose),
    }),
  });
});

const PORTAL_NAME = 'HoverCardPortal';
const [PortalProvider, usePortalContext] = createHoverCardContext(PORTAL_NAME, { forceMount: undefined });
export const HoverCardPortal = (props) => {
  const { __scopeHoverCard, forceMount, children, container } = props;
  const context = useHoverCardContext(PORTAL_NAME, __scopeHoverCard);
  return jsx(PortalProvider, {
    scope: __scopeHoverCard,
    forceMount,
    children: jsx(Presence, {
      present: forceMount || context.open,
      children: jsx(PortalPrimitive, { asChild: true, container, children }),
    }),
  });
};

const CONTENT_NAME = 'HoverCardContent';
export const HoverCardContent = React.forwardRef(function HoverCardContent(props, forwardedRef) {
  const portalContext = usePortalContext(CONTENT_NAME, props.__scopeHoverCard);
  const { forceMount = portalContext.forceMount, ...contentProps } = props;
  const context = useHoverCardContext(CONTENT_NAME, props.__scopeHoverCard);
  return jsx(Presence, {
    present: forceMount || context.open,
    children: jsx(HoverCardContentImpl, {
      'data-state': context.open ? 'open' : 'closed',
      ...contentProps,
      onPointerEnter: composeEventHandlers(props.onPointerEnter, excludeTouch(context.onOpen)),
      onPointerLeave: composeEventHandlers(props.onPointerLeave, (event) => {
        // The press that kept it open cannot end off the content where nobody hears it.
        context.isPointerDownOnContentRef.current = false;
        if (event.pointerType !== 'touch') context.onClose();
      }),
      ref: forwardedRef,
    }),
  });
});

const HoverCardContentImpl = React.forwardRef(function HoverCardContentImpl(props, forwardedRef) {
  const { __scopeHoverCard, onEscapeKeyDown, onPointerDownOutside, onFocusOutside, onInteractOutside, ...contentProps } =
    props;
  const context = useHoverCardContext(CONTENT_NAME, __scopeHoverCard);
  const popperScope = usePopperScope(__scopeHoverCard);
  const [branchNode, setBranchNode] = React.useState(null);
  const composedRefs = useComposedRefs(forwardedRef, setBranchNode);
  useFocusScopeBranch(branchNode);
  const pressEnded = () => {
    context.isPointerDownOnContentRef.current = false;
  };
  React.useEffect(() => () => pressEnded(), []);
  return jsx(DismissableLayer, {
    asChild: true,
    disableOutsidePointerEvents: false,
    onInteractOutside,
    onEscapeKeyDown,
    onPointerDownOutside,
    onFocusOutside: composeEventHandlers(onFocusOutside, (event) => event.preventDefault()),
    onDismiss: context.onDismiss,
    children: jsx(PopperPrimitive.Content, {
      ...popperScope,
      ...contentProps,
      onPointerDown: composeEventHandlers(contentProps.onPointerDown, () => {
        context.isPointerDownOnContentRef.current = true;
      }),
      onPointerUp: composeEventHandlers(contentProps.onPointerUp, pressEnded),
      onPointerCancel: composeEventHandlers(contentProps.onPointerCancel, pressEnded),
      ref: composedRefs,
      style: {
        ...contentProps.style,
        '--radix-hover-card-content-transform-origin': 'var(--radix-popper-transform-origin)',
        '--radix-hover-card-content-available-width': 'var(--radix-popper-available-width)',
        '--radix-hover-card-content-available-height': 'var(--radix-popper-available-height)',
        '--radix-hover-card-trigger-width': 'var(--radix-popper-anchor-width)',
        '--radix-hover-card-trigger-height': 'var(--radix-popper-anchor-height)',
      },
    }),
  });
});

export const HoverCardArrow = React.forwardRef(function HoverCardArrow(props, forwardedRef) {
  const { __scopeHoverCard, ...arrowProps } = props;
  const popperScope = usePopperScope(__scopeHoverCard);
  return jsx(PopperPrimitive.Arrow, { ...popperScope, ...arrowProps, ref: forwardedRef });
});

function excludeTouch(eventHandler) {
  return (event) => (event.pointerType === 'touch' ? undefined : eventHandler());
}

export {
  HoverCard as Root,
  HoverCardTrigger as Trigger,
  HoverCardPortal as Portal,
  HoverCardContent as Content,
  HoverCardArrow as Arrow,
};
