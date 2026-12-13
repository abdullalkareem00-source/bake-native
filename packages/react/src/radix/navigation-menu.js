// @radix-ui/react-navigation-menu 1.4 on native targets: the published module with what native
// targets do not have replaced. There:
//
// - A Link reports its selection by dispatching a `navigationMenu.linkSelect` CustomEvent on
//   itself (with flushSync), and closes the menu with a bubbling `navigationMenu.rootContentDismiss`
//   event that the root content listens for. Native targets have no CustomEvent or
//   dispatchEvent: `onSelect` gets a plain event with the same type, target and preventDefault,
//   and the Link (and a dismissed content: Escape, Back) closes the nearest root content through
//   React context, as the bubbling event reaches it.
// - The Indicator is portalled into the List's track with ReactDOM.createPortal. Here the
//   Indicator hands its props to the track, which renders it after the list (where the portal
//   puts it).
// - The Viewport and the Indicator size themselves with ResizeObserver (requestAnimationFrame
//   after a resize of the active content, trigger or track). Native targets have no
//   ResizeObserver: the boxes are read after each render of the Viewport / Indicator and on a
//   resize of the visual viewport (on the frames after the first commit when the document has
//   no layout yet). A box that changes size without a render of either is not followed.
// - Tabbable content is found with document.createTreeWalker and taken out of the tab order
//   (after focus leaves it) by writing `tabindex` attributes. Element handles have neither: the
//   content's tabbable elements are its Links and Triggers (the published FocusGroup items),
//   which register with the content and take `tabIndex={-1}` while it is out of the tab order.
// - The trigger's focus proxy is a VisuallyHidden span, whose inline clip, overflow, border and
//   white-space are not native styles: it is an empty 1px span placed the same way, transparent.
// - The trigger's `<span aria-owns>` (the viewport content belongs to its trigger) is not
//   rendered: the native semantic tree does not read aria-owns; the content still names its
//   trigger with aria-labelledby and the trigger names it with aria-controls.
// - The content hears a press outside it through DismissableLayer's document pointerdown, as
//   published, and closes. Focus leaving it is not reported (the native document dispatches no
//   focusin: radix/dismissable-layer.js): `onFocusOutside` on Content throws, and
//   `onInteractOutside` hears presses only.
// - `window.setTimeout` is the global setTimeout.
"use client";
import * as React from "react";
import { createContextScope } from "@radix-ui/react-context";
import { composeEventHandlers } from "@radix-ui/primitive";
import { Primitive } from "@radix-ui/react-primitive";
import { useControllableState } from "@radix-ui/react-use-controllable-state";
import { useComposedRefs } from "@radix-ui/react-compose-refs";
import { useDirection } from "@radix-ui/react-direction";
import { Presence } from "@radix-ui/react-presence";
import { createSlottable } from "@radix-ui/react-slot";
import { useId } from "@radix-ui/react-id";
import { createCollection } from "@radix-ui/react-collection";
import { DismissableLayer } from "@radix-ui/react-dismissable-layer";
import { usePrevious } from "@radix-ui/react-use-previous";
import { useLayoutEffect } from "@radix-ui/react-use-layout-effect";
import { useCallbackRef } from "@radix-ui/react-use-callback-ref";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { laidOut } from "./layout.js";

const ActivationMode = { Automatic: "automatic", Manual: "manual" };
const Orientation = { Vertical: "vertical", Horizontal: "horizontal" };
const Direction = { LTR: "ltr", RTL: "rtl" };
const NAVIGATION_MENU_NAME = "NavigationMenu";
const [Collection, useCollection, createCollectionScope] = createCollection(NAVIGATION_MENU_NAME);
const [FocusGroupCollection, useFocusGroupCollection, createFocusGroupCollectionScope] =
  createCollection(NAVIGATION_MENU_NAME);
const [createNavigationMenuContext, createNavigationMenuScope] = createContextScope(NAVIGATION_MENU_NAME, [
  createCollectionScope,
  createFocusGroupCollectionScope,
]);
const [NavigationMenuProviderImpl, useNavigationMenuContext] = createNavigationMenuContext(NAVIGATION_MENU_NAME);
const [ViewportContentProvider, useViewportContentContext] = createNavigationMenuContext(NAVIGATION_MENU_NAME);

/** What the bubbling `navigationMenu.rootContentDismiss` reaches: the nearest root content's close. */
const RootContentDismissContext = React.createContext(null);
/** The content a Link or Trigger is tabbable in: it registers there, and leaves the tab order with it. */
const TabbablesContext = React.createContext(null);

const NavigationMenu = React.forwardRef(function NavigationMenu(props, forwardedRef) {
  const {
    __scopeNavigationMenu,
    value: valueProp,
    onValueChange,
    defaultValue,
    delayDuration = 200,
    skipDelayDuration = 300,
    orientation = Orientation.Horizontal,
    dir,
    activationMode = ActivationMode.Automatic,
    ...NavigationMenuProps
  } = props;
  const [navigationMenu, setNavigationMenu] = React.useState(null);
  const composedRef = useComposedRefs(forwardedRef, setNavigationMenu);
  const direction = useDirection(dir);
  const openTimerRef = React.useRef(0);
  const closeTimerRef = React.useRef(0);
  const skipDelayTimerRef = React.useRef(0);
  const [isOpenDelayed, setIsOpenDelayed] = React.useState(true);
  const [value, setValue] = useControllableState({
    prop: valueProp,
    onChange: (value2) => {
      const isOpen = value2 !== "";
      const hasSkipDelayDuration = skipDelayDuration > 0;
      if (isOpen) {
        clearTimeout(skipDelayTimerRef.current);
        if (hasSkipDelayDuration) setIsOpenDelayed(false);
      } else {
        clearTimeout(skipDelayTimerRef.current);
        skipDelayTimerRef.current = setTimeout(() => setIsOpenDelayed(true), skipDelayDuration);
      }
      onValueChange?.(value2);
    },
    defaultProp: defaultValue ?? "",
    caller: NAVIGATION_MENU_NAME,
  });
  const startCloseTimer = React.useCallback(() => {
    clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setValue(""), 150);
  }, [setValue]);
  const handleOpen = React.useCallback(
    (itemValue) => {
      clearTimeout(closeTimerRef.current);
      setValue(itemValue);
    },
    [setValue],
  );
  const handleDelayedOpen = React.useCallback(
    (itemValue) => {
      const isOpenItem = value === itemValue;
      if (isOpenItem) {
        clearTimeout(closeTimerRef.current);
      } else {
        openTimerRef.current = setTimeout(() => {
          clearTimeout(closeTimerRef.current);
          setValue(itemValue);
        }, delayDuration);
      }
    },
    [value, setValue, delayDuration],
  );
  React.useEffect(() => {
    return () => {
      clearTimeout(openTimerRef.current);
      clearTimeout(closeTimerRef.current);
      clearTimeout(skipDelayTimerRef.current);
    };
  }, []);
  return jsx(NavigationMenuProvider, {
    scope: __scopeNavigationMenu,
    isRootMenu: true,
    value,
    dir: direction,
    orientation,
    activationMode,
    rootNavigationMenu: navigationMenu,
    onTriggerEnter: (itemValue) => {
      if (activationMode === ActivationMode.Automatic) {
        clearTimeout(openTimerRef.current);
        if (isOpenDelayed) handleDelayedOpen(itemValue);
        else handleOpen(itemValue);
      }
    },
    onTriggerLeave: () => {
      if (activationMode === ActivationMode.Automatic) {
        clearTimeout(openTimerRef.current);
        startCloseTimer();
      }
    },
    onContentEnter: () => {
      if (activationMode === ActivationMode.Automatic) clearTimeout(closeTimerRef.current);
    },
    onContentLeave: () => {
      if (activationMode === ActivationMode.Automatic) startCloseTimer();
    },
    onItemSelect: (itemValue) => {
      setValue((prevValue) => (prevValue === itemValue ? "" : itemValue));
    },
    onItemDismiss: () => setValue(""),
    children: jsx(Primitive.nav, {
      "aria-label": "Main",
      "data-orientation": orientation,
      dir: direction,
      ...NavigationMenuProps,
      ref: composedRef,
    }),
  });
});
NavigationMenu.displayName = NAVIGATION_MENU_NAME;

const SUB_NAME = "NavigationMenuSub";
const NavigationMenuSub = React.forwardRef(function NavigationMenuSub(props, forwardedRef) {
  const {
    __scopeNavigationMenu,
    value: valueProp,
    onValueChange,
    defaultValue,
    orientation = Orientation.Horizontal,
    activationMode: activationModeProp,
    disableToggle = true,
    ...subProps
  } = props;
  const context = useNavigationMenuContext(SUB_NAME, __scopeNavigationMenu);
  const activationMode = activationModeProp ?? context.activationMode;
  const [value, setValue] = useControllableState({
    prop: valueProp,
    onChange: onValueChange,
    defaultProp: defaultValue ?? "",
    caller: SUB_NAME,
  });
  return jsx(NavigationMenuProvider, {
    scope: __scopeNavigationMenu,
    isRootMenu: false,
    value,
    dir: context.dir,
    orientation,
    activationMode,
    rootNavigationMenu: context.rootNavigationMenu,
    onTriggerEnter: (itemValue) => {
      if (activationMode === ActivationMode.Automatic) setValue(itemValue);
    },
    onItemSelect: (itemValue) => {
      setValue((prevValue) => (disableToggle || prevValue !== itemValue ? itemValue : ""));
    },
    onItemDismiss: () => setValue(""),
    children: jsx(Primitive.div, { "data-orientation": orientation, ...subProps, ref: forwardedRef }),
  });
});
NavigationMenuSub.displayName = SUB_NAME;

const NavigationMenuProvider = (props) => {
  const {
    scope,
    isRootMenu,
    rootNavigationMenu,
    dir,
    orientation,
    activationMode,
    children,
    value,
    onItemSelect,
    onItemDismiss,
    onTriggerEnter,
    onTriggerLeave,
    onContentEnter,
    onContentLeave,
  } = props;
  const [viewport, setViewport] = React.useState(null);
  const [viewportContent, setViewportContent] = React.useState(() => new Map());
  const [indicatorTrack, setIndicatorTrack] = React.useState(null);
  // The Indicator's element, rendered by the track (the published portal's container).
  const [indicator] = React.useState(createIndicatorStore);
  return jsx(NavigationMenuProviderImpl, {
    scope,
    isRootMenu,
    rootNavigationMenu,
    value,
    previousValue: usePrevious(value),
    baseId: useId(),
    dir,
    orientation,
    activationMode,
    viewport,
    onViewportChange: setViewport,
    indicatorTrack,
    onIndicatorTrackChange: setIndicatorTrack,
    indicator,
    onTriggerEnter: useCallbackRef(onTriggerEnter),
    onTriggerLeave: useCallbackRef(onTriggerLeave),
    onContentEnter: useCallbackRef(onContentEnter),
    onContentLeave: useCallbackRef(onContentLeave),
    onItemSelect: useCallbackRef(onItemSelect),
    onItemDismiss: useCallbackRef(onItemDismiss),
    onViewportContentChange: React.useCallback((contentValue, contentData) => {
      setViewportContent((prevContent) => {
        prevContent.set(contentValue, contentData);
        return new Map(prevContent);
      });
    }, []),
    onViewportContentRemove: React.useCallback((contentValue) => {
      setViewportContent((prevContent) => {
        if (!prevContent.has(contentValue)) return prevContent;
        prevContent.delete(contentValue);
        return new Map(prevContent);
      });
    }, []),
    children: jsx(Collection.Provider, {
      scope,
      children: jsx(ViewportContentProvider, { scope, items: viewportContent, children }),
    }),
  });
};

const LIST_NAME = "NavigationMenuList";
const NavigationMenuList = React.forwardRef(function NavigationMenuList(props, forwardedRef) {
  const { __scopeNavigationMenu, ...listProps } = props;
  const context = useNavigationMenuContext(LIST_NAME, __scopeNavigationMenu);
  const list = jsx(Primitive.ul, { "data-orientation": context.orientation, ...listProps, ref: forwardedRef });
  return jsxs(Primitive.div, {
    style: { position: "relative" },
    ref: context.onIndicatorTrackChange,
    children: [
      jsx(
        Collection.Slot,
        {
          scope: __scopeNavigationMenu,
          children: context.isRootMenu ? jsx(FocusGroup, { asChild: true, children: list }) : list,
        },
        "list",
      ),
      // Where the published Indicator portals itself (appended to the track).
      jsx(IndicatorOutlet, { store: context.indicator }, "indicator"),
    ],
  });
});
NavigationMenuList.displayName = LIST_NAME;

const ITEM_NAME = "NavigationMenuItem";
const [NavigationMenuItemContextProvider, useNavigationMenuItemContext] = createNavigationMenuContext(ITEM_NAME);
const NavigationMenuItem = React.forwardRef(function NavigationMenuItem(props, forwardedRef) {
  const { __scopeNavigationMenu, value: valueProp, ...itemProps } = props;
  const autoValue = useId();
  const value = valueProp || autoValue || "LEGACY_REACT_AUTO_VALUE";
  const contentRef = React.useRef(null);
  const triggerRef = React.useRef(null);
  const focusProxyRef = React.useRef(null);
  // The content's tabbable elements (its Links and Triggers) and its place in the tab order.
  const tabbablesRef = React.useRef(null);
  const wasEscapeCloseRef = React.useRef(false);
  const handleContentEntry = React.useCallback((side = "start") => {
    const tabbables = tabbablesRef.current;
    if (contentRef.current && tabbables) {
      tabbables.restore();
      const candidates = tabbables.candidates();
      if (candidates.length) focusFirst(side === "start" ? candidates : candidates.reverse());
    }
  }, []);
  const handleContentExit = React.useCallback(() => {
    const tabbables = tabbablesRef.current;
    if (contentRef.current && tabbables && tabbables.candidates().length) tabbables.remove();
  }, []);
  return jsx(NavigationMenuItemContextProvider, {
    scope: __scopeNavigationMenu,
    value,
    triggerRef,
    contentRef,
    focusProxyRef,
    tabbablesRef,
    wasEscapeCloseRef,
    onEntryKeyDown: handleContentEntry,
    onFocusProxyEnter: handleContentEntry,
    onRootContentClose: handleContentExit,
    onContentFocusOutside: handleContentExit,
    children: jsx(Primitive.li, { ...itemProps, ref: forwardedRef }),
  });
});
NavigationMenuItem.displayName = ITEM_NAME;

// The published VisuallyHidden, in the inline styles native targets have: an empty span that
// takes no room and draws nothing.
const FOCUS_PROXY_STYLE = Object.freeze({
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  opacity: 0,
  pointerEvents: "none",
});

const TRIGGER_NAME = "NavigationMenuTrigger";
const NavigationMenuTrigger = React.forwardRef(function NavigationMenuTrigger(props, forwardedRef) {
  const { __scopeNavigationMenu, disabled, ...triggerProps } = props;
  const context = useNavigationMenuContext(TRIGGER_NAME, props.__scopeNavigationMenu);
  const itemContext = useNavigationMenuItemContext(TRIGGER_NAME, props.__scopeNavigationMenu);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(ref, itemContext.triggerRef, forwardedRef);
  const triggerId = makeTriggerId(context.baseId, itemContext.value);
  const contentId = makeContentId(context.baseId, itemContext.value);
  const hasPointerMoveOpenedRef = React.useRef(false);
  const wasClickCloseRef = React.useRef(false);
  const open = itemContext.value === context.value;
  return jsxs(Fragment, {
    children: [
      jsx(Collection.ItemSlot, {
        scope: __scopeNavigationMenu,
        value: itemContext.value,
        children: jsx(FocusGroupItem, {
          asChild: true,
          children: jsx(Primitive.button, {
            id: triggerId,
            disabled,
            "data-disabled": disabled ? "" : void 0,
            "data-state": getOpenState(open),
            "aria-expanded": open,
            "aria-controls": open ? contentId : void 0,
            ...triggerProps,
            ref: composedRefs,
            onPointerEnter: composeEventHandlers(props.onPointerEnter, () => {
              wasClickCloseRef.current = false;
              itemContext.wasEscapeCloseRef.current = false;
            }),
            onPointerMove: composeEventHandlers(
              props.onPointerMove,
              whenMouse(() => {
                if (
                  disabled ||
                  wasClickCloseRef.current ||
                  itemContext.wasEscapeCloseRef.current ||
                  hasPointerMoveOpenedRef.current
                )
                  return;
                context.onTriggerEnter(itemContext.value);
                hasPointerMoveOpenedRef.current = true;
              }),
            ),
            onPointerLeave: composeEventHandlers(
              props.onPointerLeave,
              whenMouse(() => {
                if (disabled) return;
                context.onTriggerLeave();
                hasPointerMoveOpenedRef.current = false;
              }),
            ),
            onClick: composeEventHandlers(props.onClick, () => {
              context.onItemSelect(itemContext.value);
              wasClickCloseRef.current = open;
            }),
            onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
              const verticalEntryKey = context.dir === Direction.RTL ? "ArrowLeft" : "ArrowRight";
              const entryKey = { horizontal: "ArrowDown", vertical: verticalEntryKey }[context.orientation];
              if (open && event.key === entryKey) {
                itemContext.onEntryKeyDown();
                event.preventDefault();
              }
            }),
          }),
        }),
      }),
      open &&
        jsx(Primitive.span, {
          "aria-hidden": true,
          tabIndex: 0,
          ref: itemContext.focusProxyRef,
          style: FOCUS_PROXY_STYLE,
          onFocus: (event) => {
            const content = itemContext.contentRef.current;
            const prevFocusedElement = event.relatedTarget;
            const wasTriggerFocused = prevFocusedElement === ref.current;
            const wasFocusFromContent = content?.contains(prevFocusedElement);
            if (wasTriggerFocused || !wasFocusFromContent) {
              itemContext.onFocusProxyEnter(wasTriggerFocused ? "start" : "end");
            }
          },
        }),
    ],
  });
});
NavigationMenuTrigger.displayName = TRIGGER_NAME;

const LINK_SELECT = "navigationMenu.linkSelect";
const ROOT_CONTENT_DISMISS = "navigationMenu.rootContentDismiss";

/** The published CustomEvent: type, target, cancelable, preventDefault. */
function linkSelectEvent(target) {
  let prevented = false;
  return {
    type: LINK_SELECT,
    target,
    currentTarget: target,
    bubbles: true,
    cancelable: true,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}

const NavigationMenuLink = React.forwardRef(function NavigationMenuLink(props, forwardedRef) {
  const { __scopeNavigationMenu, active, onSelect, ...linkProps } = props;
  const dismissRootContent = React.useContext(RootContentDismissContext);
  return jsx(FocusGroupItem, {
    asChild: true,
    children: jsx(Primitive.a, {
      "data-active": active ? "" : void 0,
      "aria-current": active ? "page" : void 0,
      ...linkProps,
      ref: forwardedRef,
      onClick: composeEventHandlers(
        props.onClick,
        (event) => {
          const selectEvent = linkSelectEvent(event.target);
          onSelect?.(selectEvent);
          if (!selectEvent.defaultPrevented && !event.metaKey) dismissRootContent?.();
        },
        { checkForDefaultPrevented: false },
      ),
    }),
  });
});
NavigationMenuLink.displayName = "NavigationMenuLink";

const INDICATOR_NAME = "NavigationMenuIndicator";
const NavigationMenuIndicator = React.forwardRef(function NavigationMenuIndicator(props, forwardedRef) {
  const { forceMount, ...indicatorProps } = props;
  const context = useNavigationMenuContext(INDICATOR_NAME, props.__scopeNavigationMenu);
  const isVisible = Boolean(context.value);
  const element = context.indicatorTrack
    ? jsx(Presence, {
        present: forceMount || isVisible,
        children: jsx(NavigationMenuIndicatorImpl, { ...indicatorProps, ref: forwardedRef }),
      })
    : null;
  // Rendered by the List's track (see the header). A render of the track does not render the
  // Indicator again (its element is unchanged there), so handing it over cannot loop.
  const store = context.indicator;
  useLayoutEffect(() => {
    store.set(element);
  });
  useLayoutEffect(() => () => store.set(null), [store]);
  return null;
});
NavigationMenuIndicator.displayName = INDICATOR_NAME;

function createIndicatorStore() {
  let element = null;
  const listeners = new Set();
  return {
    get: () => element,
    set(next) {
      if (next === element) return;
      element = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function IndicatorOutlet({ store }) {
  return React.useSyncExternalStore(store.subscribe, store.get, store.get);
}

const NavigationMenuIndicatorImpl = React.forwardRef(function NavigationMenuIndicatorImpl(props, forwardedRef) {
  const { __scopeNavigationMenu, ...indicatorProps } = props;
  const context = useNavigationMenuContext(INDICATOR_NAME, __scopeNavigationMenu);
  const getItems = useCollection(__scopeNavigationMenu);
  const [activeTrigger, setActiveTrigger] = React.useState(null);
  const [position, setPosition] = React.useState(null);
  const isHorizontal = context.orientation === Orientation.Horizontal;
  const isVisible = Boolean(context.value);
  React.useEffect(() => {
    const items = getItems();
    const triggerNode = items.find((item) => item.value === context.value)?.ref.current;
    if (triggerNode) setActiveTrigger(triggerNode);
  }, [getItems, context.value]);
  useBoxes(activeTrigger && context.indicatorTrack, () => {
    const size = isHorizontal ? activeTrigger.offsetWidth : activeTrigger.offsetHeight;
    const offset = isHorizontal ? activeTrigger.offsetLeft : activeTrigger.offsetTop;
    setPosition((prev) => (prev && prev.size === size && prev.offset === offset ? prev : { size, offset }));
  });
  return position
    ? jsx(Primitive.div, {
        "aria-hidden": true,
        "data-state": isVisible ? "visible" : "hidden",
        "data-orientation": context.orientation,
        ...indicatorProps,
        ref: forwardedRef,
        style: {
          position: "absolute",
          ...(isHorizontal
            ? {
                left: 0,
                width: position.size + "px",
                transform: `translateX(${position.offset}px)`,
                "--radix-navigation-menu-indicator-translate-x": `${position.offset}px`,
              }
            : {
                top: 0,
                height: position.size + "px",
                transform: `translateY(${position.offset}px)`,
                "--radix-navigation-menu-indicator-translate-y": `${position.offset}px`,
              }),
          ...indicatorProps.style,
        },
      })
    : null;
});

const CONTENT_NAME = "NavigationMenuContent";
const NavigationMenuContent = React.forwardRef(function NavigationMenuContent(props, forwardedRef) {
  const { forceMount, ...contentProps } = props;
  // DismissableLayer reports no focus outside the content on native targets (see the header).
  if (props.onFocusOutside != null)
    throw new Error(
      `${CONTENT_NAME}: \`onFocusOutside\` is not supported on native targets: focus leaving the content is not reported there (the native document dispatches no focusin). Instead: \`onPointerDownOutside\`, or close the menu from its Trigger, a Link, Escape / Back, or a controlled \`value\`.`,
    );
  const context = useNavigationMenuContext(CONTENT_NAME, props.__scopeNavigationMenu);
  const itemContext = useNavigationMenuItemContext(CONTENT_NAME, props.__scopeNavigationMenu);
  const composedRefs = useComposedRefs(itemContext.contentRef, forwardedRef);
  const open = itemContext.value === context.value;
  const openState = getOpenState(open);
  const commonProps = {
    value: itemContext.value,
    triggerRef: itemContext.triggerRef,
    focusProxyRef: itemContext.focusProxyRef,
    tabbablesRef: itemContext.tabbablesRef,
    wasEscapeCloseRef: itemContext.wasEscapeCloseRef,
    onContentFocusOutside: itemContext.onContentFocusOutside,
    onRootContentClose: itemContext.onRootContentClose,
    ...contentProps,
  };
  return !context.viewport
    ? jsx(Presence, {
        present: forceMount || open,
        children: jsx(NavigationMenuContentImpl, {
          "data-state": openState,
          ...commonProps,
          ref: composedRefs,
          onPointerEnter: composeEventHandlers(props.onPointerEnter, context.onContentEnter),
          onPointerLeave: composeEventHandlers(props.onPointerLeave, whenMouse(context.onContentLeave)),
          style: {
            // Prevent interaction when animating out
            pointerEvents: !open && context.isRootMenu ? "none" : void 0,
            ...commonProps.style,
          },
        }),
      })
    : jsx(ViewportContentMounter, {
        "data-state": openState,
        forceMount,
        ...commonProps,
        ref: composedRefs,
      });
});
NavigationMenuContent.displayName = CONTENT_NAME;

const ViewportContentMounter = React.forwardRef(function ViewportContentMounter(props, forwardedRef) {
  const context = useNavigationMenuContext(CONTENT_NAME, props.__scopeNavigationMenu);
  const { onViewportContentChange, onViewportContentRemove } = context;
  useLayoutEffect(() => {
    onViewportContentChange(props.value, { ref: forwardedRef, ...props });
  }, [props, forwardedRef, onViewportContentChange]);
  useLayoutEffect(() => {
    return () => onViewportContentRemove(props.value);
  }, [props.value, onViewportContentRemove]);
  return null;
});

const NavigationMenuContentImpl = React.forwardRef(function NavigationMenuContentImpl(props, forwardedRef) {
  const {
    __scopeNavigationMenu,
    value,
    triggerRef,
    focusProxyRef,
    tabbablesRef,
    wasEscapeCloseRef,
    onRootContentClose,
    onContentFocusOutside,
    ...contentProps
  } = props;
  const context = useNavigationMenuContext(CONTENT_NAME, __scopeNavigationMenu);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(ref, forwardedRef);
  const triggerId = makeTriggerId(context.baseId, value);
  const contentId = makeContentId(context.baseId, value);
  const getItems = useCollection(__scopeNavigationMenu);
  const prevMotionAttributeRef = React.useRef(null);
  const { onItemDismiss } = context;
  const tabbables = useTabbables(tabbablesRef);

  // The published root content listens for `navigationMenu.rootContentDismiss` bubbling from
  // inside it (a Link, a dismissed sub content); a sub content passes it on to its root.
  const parentDismiss = React.useContext(RootContentDismissContext);
  const handleClose = useCallbackRef(() => {
    const content = ref.current;
    if (!content) return;
    onItemDismiss();
    onRootContentClose();
    if (content.contains(document.activeElement)) triggerRef.current?.focus();
  });
  const dismiss = context.isRootMenu ? handleClose : parentDismiss;

  const motionAttribute = React.useMemo(() => {
    const items = getItems();
    const values = items.map((item) => item.value);
    if (context.dir === Direction.RTL) values.reverse();
    const index = values.indexOf(context.value);
    const prevIndex = values.indexOf(context.previousValue);
    const isSelected = value === context.value;
    const wasSelected = prevIndex === values.indexOf(value);
    if (!isSelected && !wasSelected) return prevMotionAttributeRef.current;
    const attribute = (() => {
      if (index !== prevIndex) {
        if (isSelected && prevIndex !== -1) return index > prevIndex ? "from-end" : "from-start";
        if (wasSelected && index !== -1) return index > prevIndex ? "to-start" : "to-end";
      }
      return null;
    })();
    prevMotionAttributeRef.current = attribute;
    return attribute;
  }, [context.previousValue, context.value, context.dir, getItems, value]);

  return jsx(RootContentDismissContext.Provider, {
    value: dismiss,
    children: jsx(TabbablesContext.Provider, {
      value: tabbables,
      children: jsx(FocusGroup, {
        asChild: true,
        children: jsx(DismissableLayer, {
          id: contentId,
          "aria-labelledby": triggerId,
          "data-motion": motionAttribute,
          "data-orientation": context.orientation,
          ...contentProps,
          ref: composedRefs,
          disableOutsidePointerEvents: false,
          onDismiss: () => dismiss?.(),
          onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
            const isMetaKey = event.altKey || event.ctrlKey || event.metaKey;
            const isTabKey = event.key === "Tab" && !isMetaKey;
            if (isTabKey) {
              const candidates = tabbables.candidates();
              const focusedElement = document.activeElement;
              const index = candidates.findIndex((candidate) => candidate === focusedElement);
              const isMovingBackwards = event.shiftKey;
              const nextCandidates = isMovingBackwards
                ? candidates.slice(0, index).reverse()
                : candidates.slice(index + 1, candidates.length);
              if (focusFirst(nextCandidates)) {
                event.preventDefault();
              } else {
                focusProxyRef.current?.focus();
              }
            }
          }),
          onPointerDownOutside: composeEventHandlers(props.onPointerDownOutside, (event) => {
            const target = event.target;
            const isTrigger = getItems().some((item) => item.ref.current?.contains(target));
            const isRootViewport = context.isRootMenu && context.viewport?.contains(target);
            if (isTrigger || isRootViewport || !context.isRootMenu) event.preventDefault();
          }),
          onEscapeKeyDown: composeEventHandlers(props.onEscapeKeyDown, (_event) => {
            wasEscapeCloseRef.current = true;
          }),
        }),
      }),
    }),
  });
});

/** The content's Links and Triggers, in the order they mounted (the published tree walk), and
 *  its place in the tab order. A nested content registers with its ancestors too. */
function useTabbables(apiRef) {
  const parent = React.useContext(TabbablesContext);
  const items = React.useRef(new Map()).current;
  const [removed, setRemoved] = React.useState(false);
  const outOfOrder = removed || Boolean(parent?.outOfOrder);
  const parentRegister = parent?.register;
  // Stable while the content is mounted, so an item keeps its place in the order.
  const register = React.useCallback(
    (ref) => {
      items.set(ref, ref);
      const parentCleanup = parentRegister?.(ref);
      return () => {
        items.delete(ref);
        parentCleanup?.();
      };
    },
    [items, parentRegister],
  );
  const tabbables = React.useMemo(
    () => ({
      outOfOrder,
      register,
      candidates: () => [...items.values()].map((ref) => ref.current).filter(Boolean),
      remove: () => setRemoved(true),
      restore: () => setRemoved(false),
    }),
    [items, register, outOfOrder],
  );
  React.useImperativeHandle(apiRef, () => tabbables, [tabbables]);
  return tabbables;
}

const VIEWPORT_NAME = "NavigationMenuViewport";
const Slottable = createSlottable(VIEWPORT_NAME);
const NavigationMenuViewport = React.forwardRef(function NavigationMenuViewport(props, forwardedRef) {
  const { forceMount, ...viewportProps } = props;
  const context = useNavigationMenuContext(VIEWPORT_NAME, props.__scopeNavigationMenu);
  const open = Boolean(context.value);
  return jsx(Presence, {
    present: forceMount || open,
    children: jsx(NavigationMenuViewportImpl, { ...viewportProps, ref: forwardedRef }),
  });
});
NavigationMenuViewport.displayName = VIEWPORT_NAME;

const NavigationMenuViewportImpl = React.forwardRef(function NavigationMenuViewportImpl(props, forwardedRef) {
  const { __scopeNavigationMenu, children, ...viewportImplProps } = props;
  const context = useNavigationMenuContext(VIEWPORT_NAME, __scopeNavigationMenu);
  const composedRefs = useComposedRefs(forwardedRef, context.onViewportChange);
  const viewportContentContext = useViewportContentContext(CONTENT_NAME, props.__scopeNavigationMenu);
  const [size, setSize] = React.useState(null);
  const [content, setContent] = React.useState(null);
  const viewportWidth = size ? size.width + "px" : void 0;
  const viewportHeight = size ? size.height + "px" : void 0;
  const open = Boolean(context.value);
  const activeContentValue = open ? context.value : context.previousValue;
  useBoxes(content, () => {
    const width = content.offsetWidth;
    const height = content.offsetHeight;
    setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  });
  return jsxs(Primitive.div, {
    "data-state": getOpenState(open),
    "data-orientation": context.orientation,
    ...viewportImplProps,
    ref: composedRefs,
    style: {
      // Prevent interaction when animating out
      pointerEvents: !open && context.isRootMenu ? "none" : void 0,
      "--radix-navigation-menu-viewport-width": viewportWidth,
      "--radix-navigation-menu-viewport-height": viewportHeight,
      ...viewportImplProps.style,
    },
    onPointerEnter: composeEventHandlers(props.onPointerEnter, context.onContentEnter),
    onPointerLeave: composeEventHandlers(props.onPointerLeave, whenMouse(context.onContentLeave)),
    children: [
      jsx(Slottable, { children }, "children"),
      ...Array.from(viewportContentContext.items).map(([value, { ref, forceMount, ...props2 }]) => {
        const isActive = activeContentValue === value;
        return jsx(
          Presence,
          {
            present: forceMount || isActive,
            children: jsx(NavigationMenuViewportItem, {
              ...props2,
              contentRef: ref,
              isActive,
              onActiveContentChange: setContent,
            }),
          },
          value,
        );
      }),
    ],
  });
});

const NavigationMenuViewportItem = ({ contentRef, isActive, onActiveContentChange, ...props }) => {
  const handleContentChange = React.useCallback(
    (node) => {
      if (isActive && node) onActiveContentChange(node);
    },
    [isActive, onActiveContentChange],
  );
  const composedRefs = useComposedRefs(contentRef, handleContentChange);
  return jsx(NavigationMenuContentImpl, { ...props, ref: composedRefs });
};

const FOCUS_GROUP_NAME = "FocusGroup";
const FocusGroup = React.forwardRef(function FocusGroup(props, forwardedRef) {
  const { __scopeNavigationMenu, ...groupProps } = props;
  const context = useNavigationMenuContext(FOCUS_GROUP_NAME, __scopeNavigationMenu);
  return jsx(FocusGroupCollection.Provider, {
    scope: __scopeNavigationMenu,
    children: jsx(FocusGroupCollection.Slot, {
      scope: __scopeNavigationMenu,
      children: jsx(Primitive.div, { dir: context.dir, ...groupProps, ref: forwardedRef }),
    }),
  });
});

const ARROW_KEYS = ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"];
const FOCUS_GROUP_ITEM_NAME = "FocusGroupItem";
const FocusGroupItem = React.forwardRef(function FocusGroupItem(props, forwardedRef) {
  const { __scopeNavigationMenu, ...groupProps } = props;
  const getItems = useFocusGroupCollection(__scopeNavigationMenu);
  const context = useNavigationMenuContext(FOCUS_GROUP_ITEM_NAME, __scopeNavigationMenu);
  // Tabbable in the content it is in (the published tree walk finds it there).
  const tabbables = React.useContext(TabbablesContext);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  const register = tabbables?.register;
  React.useEffect(() => register?.(ref), [register]);
  return jsx(FocusGroupCollection.ItemSlot, {
    scope: __scopeNavigationMenu,
    children: jsx(Primitive.button, {
      ...(tabbables?.outOfOrder && { tabIndex: -1 }),
      ...groupProps,
      ref: composedRefs,
      onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
        const isFocusNavigationKey = ["Home", "End", ...ARROW_KEYS].includes(event.key);
        if (isFocusNavigationKey) {
          let candidateNodes = getItems().map((item) => item.ref.current);
          const prevItemKey = context.dir === Direction.RTL ? "ArrowRight" : "ArrowLeft";
          const prevKeys = [prevItemKey, "ArrowUp", "End"];
          if (prevKeys.includes(event.key)) candidateNodes.reverse();
          if (ARROW_KEYS.includes(event.key)) {
            const currentIndex = candidateNodes.indexOf(event.currentTarget);
            candidateNodes = candidateNodes.slice(currentIndex + 1);
          }
          setTimeout(() => focusFirst(candidateNodes));
          event.preventDefault();
        }
      }),
    }),
  });
});

function focusFirst(candidates) {
  const previouslyFocusedElement = document.activeElement;
  return candidates.some((candidate) => {
    if (candidate === previouslyFocusedElement) return true;
    candidate.focus();
    return document.activeElement !== previouslyFocusedElement;
  });
}

/** Reads boxes with `measure` after each render while `element` is set, and when the visual
 *  viewport resizes (the published ResizeObserver; see the header). Before the document has a
 *  layout, on the frames after the first commit. */
function useBoxes(element, measure) {
  const handleMeasure = useCallbackRef(measure);
  useLayoutEffect(() => {
    if (!element) return;
    if (laidOut()) {
      handleMeasure();
      return;
    }
    let frame = requestAnimationFrame(function retry() {
      if (laidOut()) handleMeasure();
      else frame = requestAnimationFrame(retry);
    });
    return () => cancelAnimationFrame(frame);
  });
  React.useEffect(() => {
    const vp = globalThis.visualViewport;
    if (!element || !vp || typeof vp.addEventListener !== "function") return;
    vp.addEventListener("resize", handleMeasure);
    return () => vp.removeEventListener("resize", handleMeasure);
  }, [element, handleMeasure]);
}

function getOpenState(open) {
  return open ? "open" : "closed";
}
function makeTriggerId(baseId, value) {
  return `${baseId}-trigger-${value}`;
}
function makeContentId(baseId, value) {
  return `${baseId}-content-${value}`;
}
function whenMouse(handler) {
  return (event) => (event.pointerType === "mouse" ? handler(event) : void 0);
}

const Root = NavigationMenu;
const Sub = NavigationMenuSub;
const List = NavigationMenuList;
const Item = NavigationMenuItem;
const Trigger = NavigationMenuTrigger;
const Link = NavigationMenuLink;
const Indicator = NavigationMenuIndicator;
const Content = NavigationMenuContent;
const Viewport = NavigationMenuViewport;

export {
  Content,
  Indicator,
  Item,
  Link,
  List,
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuSub,
  NavigationMenuTrigger,
  NavigationMenuViewport,
  Root,
  Sub,
  Trigger,
  Viewport,
  createNavigationMenuScope,
};
