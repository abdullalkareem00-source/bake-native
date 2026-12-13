// @radix-ui/react-tooltip on native targets: the published state (delayed / instant open, the
// provider's skip delay), trigger and content, on the native Popper (radix/popper.js). The
// published module reaches for the document and the window. Here:
//
// - One tooltip open at a time: opening one closes the others (the published `tooltip.open`
//   document event) through a set of the open tooltips' close functions.
// - The hoverable content's grace area (the pointer crossing from the trigger to the content)
//   cannot follow the pointer between elements: the document hears no pointermove on native
//   targets. Leaving the trigger or the content starts a close that entering the other cancels
//   within the provider's `skipDelayDuration` (300 ms by default) — the time Radix gives a
//   pointer to reach another tooltip without the delay.
// - A press that ends off the trigger is not heard by the document: the trigger forgets it when
//   the pointer leaves, so keyboard focus after it still opens the tooltip.
// - The content does not close when an ancestor of its trigger scrolls (window scroll events).
import * as React from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';
import { composeEventHandlers } from '@radix-ui/primitive';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { createContextScope } from '@radix-ui/react-context';
import { DismissableLayer } from '@radix-ui/react-dismissable-layer';
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope';
import { useId } from '@radix-ui/react-id';
import * as PopperPrimitive from '@radix-ui/react-popper';
import { createPopperScope } from '@radix-ui/react-popper';
import { Portal as PortalPrimitive } from '@radix-ui/react-portal';
import { Presence } from '@radix-ui/react-presence';
import { Primitive } from '@radix-ui/react-primitive';
import { createSlottable } from '@radix-ui/react-slot';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useLayoutEffect } from '@radix-ui/react-use-layout-effect';
import * as VisuallyHiddenPrimitive from '@radix-ui/react-visually-hidden';

const [createTooltipContext, createTooltipScope] = createContextScope('Tooltip', [createPopperScope]);
export { createTooltipScope };
const usePopperScope = createPopperScope();

// The close functions of the open tooltips (the published `tooltip.open` event).
const openTooltips = new Set();

const PROVIDER_NAME = 'TooltipProvider';
const DEFAULT_DELAY_DURATION = 700;
const [TooltipProviderContextProvider, useTooltipProviderContext] = createTooltipContext(PROVIDER_NAME);

export const TooltipProvider = (props) => {
  const {
    __scopeTooltip,
    delayDuration = DEFAULT_DELAY_DURATION,
    skipDelayDuration = 300,
    disableHoverableContent = false,
    children,
  } = props;
  const isOpenDelayedRef = React.useRef(true);
  const isPointerInTransitRef = React.useRef(false);
  const skipDelayTimerRef = React.useRef(0);
  React.useEffect(() => {
    const skipDelayTimer = skipDelayTimerRef.current;
    return () => clearTimeout(skipDelayTimer);
  }, []);
  return jsx(TooltipProviderContextProvider, {
    scope: __scopeTooltip,
    isOpenDelayedRef,
    delayDuration,
    skipDelayDuration,
    onOpen: React.useCallback(() => {
      if (skipDelayDuration <= 0) return;
      clearTimeout(skipDelayTimerRef.current);
      isOpenDelayedRef.current = false;
    }, [skipDelayDuration]),
    onClose: React.useCallback(() => {
      if (skipDelayDuration <= 0) return;
      clearTimeout(skipDelayTimerRef.current);
      skipDelayTimerRef.current = setTimeout(() => (isOpenDelayedRef.current = true), skipDelayDuration);
    }, [skipDelayDuration]),
    isPointerInTransitRef,
    onPointerInTransitChange: React.useCallback((inTransit) => {
      isPointerInTransitRef.current = inTransit;
    }, []),
    disableHoverableContent,
    children,
  });
};

const TOOLTIP_NAME = 'Tooltip';
const [TooltipContextProvider, useTooltipContext] = createTooltipContext(TOOLTIP_NAME);

export const Tooltip = (props) => {
  const {
    __scopeTooltip,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    disableHoverableContent: disableHoverableContentProp,
    delayDuration: delayDurationProp,
  } = props;
  const providerContext = useTooltipProviderContext(TOOLTIP_NAME, props.__scopeTooltip);
  const popperScope = usePopperScope(__scopeTooltip);
  const [trigger, setTrigger] = React.useState(null);
  const [contentIdState, setContentId] = React.useState(undefined);
  const generatedContentId = useId();
  const openTimerRef = React.useRef(0);
  const graceTimerRef = React.useRef(0);
  const disableHoverableContent = disableHoverableContentProp ?? providerContext.disableHoverableContent;
  const delayDuration = delayDurationProp ?? providerContext.delayDuration;
  const wasOpenDelayedRef = React.useRef(false);
  // This tooltip's entry in `openTooltips`.
  const handleCloseRef = React.useRef(undefined);
  const closeSelf = React.useCallback(() => handleCloseRef.current?.(), []);
  const [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? false,
    onChange: (next) => {
      if (next) {
        providerContext.onOpen();
        for (const close of [...openTooltips]) if (close !== closeSelf) close();
      } else {
        providerContext.onClose();
      }
      onOpenChange?.(next);
    },
    caller: TOOLTIP_NAME,
  });
  const stateAttribute = React.useMemo(
    () => (open ? (wasOpenDelayedRef.current ? 'delayed-open' : 'instant-open') : 'closed'),
    [open],
  );
  const clearTimers = () => {
    clearTimeout(openTimerRef.current);
    clearTimeout(graceTimerRef.current);
    openTimerRef.current = graceTimerRef.current = 0;
  };
  const handleOpen = React.useCallback(() => {
    clearTimers();
    wasOpenDelayedRef.current = false;
    setOpen(true);
  }, [setOpen]);
  const handleClose = React.useCallback(() => {
    clearTimers();
    setOpen(false);
  }, [setOpen]);
  handleCloseRef.current = handleClose;
  React.useEffect(() => {
    if (!open) return;
    openTooltips.add(closeSelf);
    return () => {
      openTooltips.delete(closeSelf);
    };
  }, [open, closeSelf]);
  const handleDelayedOpen = React.useCallback(() => {
    clearTimers();
    openTimerRef.current = setTimeout(() => {
      wasOpenDelayedRef.current = true;
      setOpen(true);
      openTimerRef.current = 0;
    }, delayDuration);
  }, [delayDuration, setOpen]);
  // The grace area: leaving the trigger or the content closes unless the other is entered.
  const { onPointerInTransitChange, skipDelayDuration } = providerContext;
  const startGrace = React.useCallback(() => {
    clearTimeout(graceTimerRef.current);
    onPointerInTransitChange(true);
    graceTimerRef.current = setTimeout(() => {
      graceTimerRef.current = 0;
      onPointerInTransitChange(false);
      setOpen(false);
    }, skipDelayDuration);
  }, [onPointerInTransitChange, skipDelayDuration, setOpen]);
  const endGrace = React.useCallback(() => {
    if (!graceTimerRef.current) return;
    clearTimeout(graceTimerRef.current);
    graceTimerRef.current = 0;
    onPointerInTransitChange(false);
  }, [onPointerInTransitChange]);
  React.useEffect(
    () => () => {
      clearTimeout(openTimerRef.current);
      clearTimeout(graceTimerRef.current);
    },
    [],
  );
  const contentId = contentIdState ?? generatedContentId;
  return jsx(PopperPrimitive.Root, {
    ...popperScope,
    children: jsx(TooltipContextProvider, {
      scope: __scopeTooltip,
      contentId,
      setContentId,
      open,
      stateAttribute,
      trigger,
      onTriggerChange: setTrigger,
      onTriggerEnter: React.useCallback(() => {
        endGrace();
        if (providerContext.isOpenDelayedRef.current) handleDelayedOpen();
        else handleOpen();
      }, [providerContext.isOpenDelayedRef, handleDelayedOpen, handleOpen, endGrace]),
      onTriggerLeave: React.useCallback(() => {
        if (disableHoverableContent) {
          handleClose();
        } else {
          clearTimeout(openTimerRef.current);
          openTimerRef.current = 0;
          if (open) startGrace();
        }
      }, [handleClose, disableHoverableContent, open, startGrace]),
      onContentEnter: endGrace,
      onContentLeave: startGrace,
      onOpen: handleOpen,
      onClose: handleClose,
      disableHoverableContent,
      children,
    }),
  });
};

const TRIGGER_NAME = 'TooltipTrigger';
export const TooltipTrigger = React.forwardRef(function TooltipTrigger(props, forwardedRef) {
  const { __scopeTooltip, 'aria-describedby': ariaDescribedby, ...triggerProps } = props;
  const context = useTooltipContext(TRIGGER_NAME, __scopeTooltip);
  const providerContext = useTooltipProviderContext(TRIGGER_NAME, __scopeTooltip);
  const popperScope = usePopperScope(__scopeTooltip);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange);
  const isPointerDownRef = React.useRef(false);
  const hasPointerMoveOpenedRef = React.useRef(false);
  return jsx(PopperPrimitive.Anchor, {
    asChild: true,
    ...popperScope,
    children: jsx(Primitive.button, {
      'aria-describedby': context.open ? concatAriaDescribedby(ariaDescribedby, context.contentId) : ariaDescribedby,
      'data-state': context.stateAttribute,
      ...triggerProps,
      ref: composedRefs,
      onPointerMove: composeEventHandlers(props.onPointerMove, (event) => {
        if (event.pointerType === 'touch') return;
        if (!hasPointerMoveOpenedRef.current && !providerContext.isPointerInTransitRef.current) {
          context.onTriggerEnter();
          hasPointerMoveOpenedRef.current = true;
        }
      }),
      onPointerEnter: composeEventHandlers(props.onPointerEnter, (event) => {
        if (event.pointerType !== 'touch' && providerContext.isPointerInTransitRef.current) context.onTriggerEnter();
      }),
      onPointerLeave: composeEventHandlers(props.onPointerLeave, () => {
        context.onTriggerLeave();
        hasPointerMoveOpenedRef.current = false;
        isPointerDownRef.current = false;
      }),
      onPointerDown: composeEventHandlers(props.onPointerDown, () => {
        if (context.open) context.onClose();
        isPointerDownRef.current = true;
      }),
      onPointerUp: composeEventHandlers(props.onPointerUp, () => {
        isPointerDownRef.current = false;
      }),
      onPointerCancel: composeEventHandlers(props.onPointerCancel, () => {
        isPointerDownRef.current = false;
      }),
      onFocus: composeEventHandlers(props.onFocus, () => {
        if (!isPointerDownRef.current) context.onOpen();
      }),
      onBlur: composeEventHandlers(props.onBlur, context.onClose),
      onClick: composeEventHandlers(props.onClick, context.onClose),
    }),
  });
});

const PORTAL_NAME = 'TooltipPortal';
const [PortalProvider, usePortalContext] = createTooltipContext(PORTAL_NAME, { forceMount: undefined });
export const TooltipPortal = (props) => {
  const { __scopeTooltip, forceMount, children, container } = props;
  const context = useTooltipContext(PORTAL_NAME, __scopeTooltip);
  return jsx(PortalProvider, {
    scope: __scopeTooltip,
    forceMount,
    children: jsx(Presence, {
      present: forceMount || context.open,
      children: jsx(PortalPrimitive, { asChild: true, container, children }),
    }),
  });
};

const CONTENT_NAME = 'TooltipContent';
export const TooltipContent = React.forwardRef(function TooltipContent(props, forwardedRef) {
  const portalContext = usePortalContext(CONTENT_NAME, props.__scopeTooltip);
  const { forceMount = portalContext.forceMount, side = 'top', ...contentProps } = props;
  const context = useTooltipContext(CONTENT_NAME, props.__scopeTooltip);
  const hoverable = !context.disableHoverableContent;
  return jsx(Presence, {
    present: forceMount || context.open,
    children: jsx(TooltipContentImpl, {
      side,
      ...contentProps,
      ...(hoverable && {
        onPointerEnter: composeEventHandlers(contentProps.onPointerEnter, context.onContentEnter),
        onPointerLeave: composeEventHandlers(contentProps.onPointerLeave, context.onContentLeave),
      }),
      ref: forwardedRef,
    }),
  });
});

const Slottable = createSlottable('TooltipContent');
const TooltipContentImpl = React.forwardRef(function TooltipContentImpl(props, forwardedRef) {
  const {
    __scopeTooltip,
    children,
    'aria-label': ariaLabel,
    id: idProp,
    onEscapeKeyDown,
    onPointerDownOutside,
    ...contentProps
  } = props;
  const context = useTooltipContext(CONTENT_NAME, __scopeTooltip);
  const popperScope = usePopperScope(__scopeTooltip);
  const [contentNode, setContentNode] = React.useState(null);
  const composedRefs = useComposedRefs(forwardedRef, setContentNode);
  useFocusScopeBranch(contentNode);
  const { setContentId } = context;
  useLayoutEffect(() => {
    setContentId(idProp);
    return () => setContentId(undefined);
  }, [idProp, setContentId]);
  return jsx(DismissableLayer, {
    asChild: true,
    disableOutsidePointerEvents: false,
    onEscapeKeyDown,
    onPointerDownOutside,
    onFocusOutside: (event) => event.preventDefault(),
    onDismiss: context.onClose,
    children: jsxs(PopperPrimitive.Content, {
      'data-state': context.stateAttribute,
      role: ariaLabel ? undefined : 'tooltip',
      id: ariaLabel ? undefined : context.contentId,
      ...popperScope,
      ...contentProps,
      ref: composedRefs,
      style: {
        ...contentProps.style,
        '--radix-tooltip-content-transform-origin': 'var(--radix-popper-transform-origin)',
        '--radix-tooltip-content-available-width': 'var(--radix-popper-available-width)',
        '--radix-tooltip-content-available-height': 'var(--radix-popper-available-height)',
        '--radix-tooltip-trigger-width': 'var(--radix-popper-anchor-width)',
        '--radix-tooltip-trigger-height': 'var(--radix-popper-anchor-height)',
      },
      children: [
        jsx(Slottable, { children }),
        ariaLabel
          ? jsx(VisuallyHiddenPrimitive.Root, { id: context.contentId, role: 'tooltip', children: ariaLabel })
          : null,
      ],
    }),
  });
});

export const TooltipArrow = React.forwardRef(function TooltipArrow(props, forwardedRef) {
  const { __scopeTooltip, ...arrowProps } = props;
  const popperScope = usePopperScope(__scopeTooltip);
  return jsx(PopperPrimitive.Arrow, { ...popperScope, ...arrowProps, ref: forwardedRef });
});

function concatAriaDescribedby(...ids) {
  return ids.filter(Boolean).join(' ') || undefined;
}

export {
  TooltipProvider as Provider,
  Tooltip as Root,
  TooltipTrigger as Trigger,
  TooltipPortal as Portal,
  TooltipContent as Content,
  TooltipArrow as Arrow,
};
