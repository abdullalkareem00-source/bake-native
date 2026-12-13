// @radix-ui/react-menu on native targets (DropdownMenu, ContextMenu and Menubar are built on it):
// the published menu, submenus, items, checkbox / radio items and typeahead on the native
// Popper, DismissableLayer, FocusScope, RovingFocusGroup and Presence, with what native targets
// do not have replaced:
// - Keyboard or pointer: the published root listens on `document` for keydown, pointerdown and
//   pointermove to know whether the menu is being used with the keyboard (it then focuses the
//   first item as the content opens). Here the keys and pointers that reach the menu's own
//   elements (its anchor, usually the trigger, and its content) set it.
// - The published root closes the menu on the window's `blur`; native targets have no window
//   events, so an app that goes to the background keeps its menu open.
// - Selecting an item: the published item dispatches a `menu.itemSelect` CustomEvent on itself
//   (with flushSync) and runs `element.click()` for Enter, Space and a press that started outside
//   the item. Native targets have neither: `onSelect` gets a plain event with the same type,
//   target and preventDefault, and the item's own click handler runs for those keys and presses.
// - The item's typeahead text is its `textValue`, else the text of its children (the published
//   item reads `textContent` from the DOM).
// - `closest('[data-radix-menu-content]')` is `contains` on the content: a submenu's content is
//   its own top-layer element, so a key inside a submenu is not inside its parent.
// - The content's inline `outline: none` reaches the checked host (checked-host.js allows it).
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createCollection } from '@radix-ui/react-collection';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { createContextScope } from '@radix-ui/react-context';
import { useDirection } from '@radix-ui/react-direction';
import { DismissableLayer } from '@radix-ui/react-dismissable-layer';
import { useFocusGuards } from '@radix-ui/react-focus-guards';
import {
  FocusScope,
  FocusScopeBranchProvider,
  useFocusScopeBranch,
  useFocusScopeBranchRegistry,
} from '@radix-ui/react-focus-scope';
import { useId } from '@radix-ui/react-id';
import * as PopperPrimitive from '@radix-ui/react-popper';
import { createPopperScope } from '@radix-ui/react-popper';
import { Portal as PortalPrimitive } from '@radix-ui/react-portal';
import { Presence } from '@radix-ui/react-presence';
import { Primitive } from '@radix-ui/react-primitive';
import * as RovingFocusGroup from '@radix-ui/react-roving-focus';
import { createRovingFocusGroupScope } from '@radix-ui/react-roving-focus';
import { createSlot } from '@radix-ui/react-slot';
import { useCallbackRef } from '@radix-ui/react-use-callback-ref';
import { hideOthers } from 'aria-hidden';
import { RemoveScroll } from 'react-remove-scroll';
import { jsx } from 'react/jsx-runtime';

const Direction = { LTR: 'ltr', RTL: 'rtl' };
const SELECTION_KEYS = ['Enter', ' '];
const FIRST_KEYS = ['ArrowDown', 'PageUp', 'Home'];
const LAST_KEYS = ['ArrowUp', 'PageDown', 'End'];
const FIRST_LAST_KEYS = [...FIRST_KEYS, ...LAST_KEYS];
const SUB_OPEN_KEYS = { ltr: [...SELECTION_KEYS, 'ArrowRight'], rtl: [...SELECTION_KEYS, 'ArrowLeft'] };
const SUB_CLOSE_KEYS = { ltr: ['ArrowLeft'], rtl: ['ArrowRight'] };

const MENU_NAME = 'Menu';
const [Collection, useCollection, createCollectionScope] = createCollection(MENU_NAME);
const [createMenuContext, createMenuScope] = createContextScope(MENU_NAME, [
  createCollectionScope,
  createPopperScope,
  createRovingFocusGroupScope,
]);
const usePopperScope = createPopperScope();
const useRovingFocusGroupScope = createRovingFocusGroupScope();
const [MenuProvider, useMenuContext] = createMenuContext(MENU_NAME);
const [MenuRootProvider, useMenuRootContext] = createMenuContext(MENU_NAME);
export { createMenuScope };

export const Menu = (props) => {
  const { __scopeMenu, open = false, children, dir, onOpenChange, modal = true } = props;
  const popperScope = usePopperScope(__scopeMenu);
  const [content, setContent] = React.useState(null);
  const isUsingKeyboardRef = React.useRef(false);
  const handleOpenChange = useCallbackRef(onOpenChange);
  const direction = useDirection(dir);
  return jsx(PopperPrimitive.Root, {
    ...popperScope,
    children: jsx(MenuProvider, {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: jsx(MenuRootProvider, {
        scope: __scopeMenu,
        onClose: React.useCallback(() => handleOpenChange(false), [handleOpenChange]),
        isUsingKeyboardRef,
        dir: direction,
        modal,
        children,
      }),
    }),
  });
};

/** Keys and pointers on the menu's own elements: whether it is used with the keyboard. */
function keyboardTracking(rootContext, props) {
  if (!rootContext) return {};
  const pointer = () => {
    rootContext.isUsingKeyboardRef.current = false;
  };
  return {
    onKeyDown: composeEventHandlers(
      props.onKeyDown,
      () => {
        rootContext.isUsingKeyboardRef.current = true;
      },
      { checkForDefaultPrevented: false },
    ),
    onPointerDown: composeEventHandlers(props.onPointerDown, pointer, { checkForDefaultPrevented: false }),
    onPointerMove: composeEventHandlers(props.onPointerMove, pointer, { checkForDefaultPrevented: false }),
  };
}

export const MenuAnchor = React.forwardRef(function MenuAnchor(props, forwardedRef) {
  const { __scopeMenu, ...anchorProps } = props;
  const popperScope = usePopperScope(__scopeMenu);
  const rootContext = useMenuRootContext('MenuAnchor', __scopeMenu);
  return jsx(PopperPrimitive.Anchor, {
    ...popperScope,
    ...anchorProps,
    ...(anchorProps.virtualRef ? null : keyboardTracking(rootContext, anchorProps)),
    ref: forwardedRef,
  });
});

const PORTAL_NAME = 'MenuPortal';
const [PortalProvider, usePortalContext] = createMenuContext(PORTAL_NAME, { forceMount: undefined });
export const MenuPortal = (props) => {
  const { __scopeMenu, forceMount, children, container } = props;
  const context = useMenuContext(PORTAL_NAME, __scopeMenu);
  return jsx(PortalProvider, {
    scope: __scopeMenu,
    forceMount,
    children: jsx(Presence, {
      present: forceMount || context.open,
      children: jsx(PortalPrimitive, { asChild: true, container, children }),
    }),
  });
};

const CONTENT_NAME = 'MenuContent';
const [MenuContentProvider, useMenuContentContext] = createMenuContext(CONTENT_NAME);
export const MenuContent = React.forwardRef(function MenuContent(props, forwardedRef) {
  const portalContext = usePortalContext(CONTENT_NAME, props.__scopeMenu);
  const { forceMount = portalContext.forceMount, ...contentProps } = props;
  const context = useMenuContext(CONTENT_NAME, props.__scopeMenu);
  const rootContext = useMenuRootContext(CONTENT_NAME, props.__scopeMenu);
  return jsx(Collection.Provider, {
    scope: props.__scopeMenu,
    children: jsx(Presence, {
      present: forceMount || context.open,
      children: jsx(Collection.Slot, {
        scope: props.__scopeMenu,
        children: rootContext.modal
          ? jsx(MenuRootContentModal, { ...contentProps, ref: forwardedRef })
          : jsx(MenuRootContentNonModal, { ...contentProps, ref: forwardedRef }),
      }),
    }),
  });
});

const MenuRootContentModal = React.forwardRef(function MenuRootContentModal(props, forwardedRef) {
  const context = useMenuContext(CONTENT_NAME, props.__scopeMenu);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  React.useEffect(() => {
    const content = ref.current;
    if (content) return hideOthers(content);
  }, []);
  return jsx(MenuContentImpl, {
    ...props,
    ref: composedRefs,
    trapFocus: context.open,
    disableOutsidePointerEvents: context.open,
    disableOutsideScroll: true,
    onFocusOutside: composeEventHandlers(props.onFocusOutside, (event) => event.preventDefault(), {
      checkForDefaultPrevented: false,
    }),
    onDismiss: () => context.onOpenChange(false),
  });
});

const MenuRootContentNonModal = React.forwardRef(function MenuRootContentNonModal(props, forwardedRef) {
  const context = useMenuContext(CONTENT_NAME, props.__scopeMenu);
  return jsx(MenuContentImpl, {
    ...props,
    ref: forwardedRef,
    trapFocus: false,
    disableOutsidePointerEvents: false,
    disableOutsideScroll: false,
    onDismiss: () => context.onOpenChange(false),
  });
});

const Slot = createSlot('MenuContent.ScrollLock');
const MenuContentImpl = React.forwardRef(function MenuContentImpl(props, forwardedRef) {
  const {
    __scopeMenu,
    loop = false,
    trapFocus,
    onOpenAutoFocus,
    onCloseAutoFocus,
    disableOutsidePointerEvents,
    onEntryFocus,
    onEscapeKeyDown,
    onPointerDownOutside,
    onFocusOutside,
    onInteractOutside,
    onDismiss,
    disableOutsideScroll,
    ...contentProps
  } = props;
  const context = useMenuContext(CONTENT_NAME, __scopeMenu);
  const rootContext = useMenuRootContext(CONTENT_NAME, __scopeMenu);
  const popperScope = usePopperScope(__scopeMenu);
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu);
  const getItems = useCollection(__scopeMenu);
  const [currentItemId, setCurrentItemId] = React.useState(null);
  const contentRef = React.useRef(null);
  const [branchNode, setBranchNode] = React.useState(null);
  useFocusScopeBranch(branchNode);
  const { nodes: branchNodes, registry: branchRegistry } = useFocusScopeBranchRegistry();
  const isModal = Boolean(trapFocus || disableOutsideScroll);
  const composedRefs = useComposedRefs(forwardedRef, contentRef, context.onContentChange, setBranchNode);
  const timerRef = React.useRef(0);
  const searchRef = React.useRef('');
  const pointerGraceTimerRef = React.useRef(0);
  const pointerGraceIntentRef = React.useRef(null);
  const pointerDirRef = React.useRef('right');
  const lastPointerXRef = React.useRef(0);
  const shards = React.useMemo(
    () => (disableOutsideScroll ? [contentRef, ...branchNodes.map((node) => ({ current: node }))] : []),
    [contentRef, branchNodes, disableOutsideScroll],
  );
  const ScrollLockWrapper = disableOutsideScroll ? RemoveScroll : React.Fragment;
  const scrollLockWrapperProps = disableOutsideScroll ? { as: Slot, allowPinchZoom: true, shards } : undefined;

  const handleTypeaheadSearch = (key) => {
    const search = searchRef.current + key;
    const items = getItems().filter((item) => !item.disabled);
    const currentItem = document.activeElement;
    const currentMatch = items.find((item) => item.ref.current === currentItem)?.textValue;
    const values = items.map((item) => item.textValue);
    const nextMatch = getNextMatch(values, search, currentMatch);
    const newItem = items.find((item) => item.textValue === nextMatch)?.ref.current;
    (function updateSearch(value) {
      searchRef.current = value;
      clearTimeout(timerRef.current);
      if (value !== '') timerRef.current = setTimeout(() => updateSearch(''), 1000);
    })(search);
    if (newItem) setTimeout(() => newItem.focus());
  };
  React.useEffect(() => () => clearTimeout(timerRef.current), []);
  useFocusGuards();

  const isPointerMovingToSubmenu = React.useCallback((event) => {
    const isMovingTowards = pointerDirRef.current === pointerGraceIntentRef.current?.side;
    return isMovingTowards && isPointerInGraceArea(event, pointerGraceIntentRef.current?.area);
  }, []);
  const tracking = keyboardTracking(rootContext, contentProps);

  return jsx(MenuContentProvider, {
    scope: __scopeMenu,
    searchRef,
    onItemEnter: React.useCallback(
      (event) => {
        if (isPointerMovingToSubmenu(event)) event.preventDefault();
      },
      [isPointerMovingToSubmenu],
    ),
    onItemLeave: React.useCallback(
      (event) => {
        if (isPointerMovingToSubmenu(event)) return;
        contentRef.current?.focus();
        setCurrentItemId(null);
      },
      [isPointerMovingToSubmenu],
    ),
    onTriggerLeave: React.useCallback(
      (event) => {
        if (isPointerMovingToSubmenu(event)) event.preventDefault();
      },
      [isPointerMovingToSubmenu],
    ),
    pointerGraceTimerRef,
    onPointerGraceIntentChange: React.useCallback((intent) => {
      pointerGraceIntentRef.current = intent;
    }, []),
    children: jsx(FocusScopeBranchProvider, {
      registry: isModal ? branchRegistry : null,
      children: jsx(ScrollLockWrapper, {
        ...scrollLockWrapperProps,
        children: jsx(FocusScope, {
          asChild: true,
          trapped: trapFocus,
          branches: branchNodes,
          onMountAutoFocus: composeEventHandlers(onOpenAutoFocus, (event) => {
            event.preventDefault();
            contentRef.current?.focus({ preventScroll: true });
          }),
          onUnmountAutoFocus: onCloseAutoFocus,
          children: jsx(DismissableLayer, {
            asChild: true,
            disableOutsidePointerEvents,
            onEscapeKeyDown,
            onPointerDownOutside,
            onFocusOutside,
            onInteractOutside,
            onDismiss,
            children: jsx(RovingFocusGroup.Root, {
              asChild: true,
              ...rovingFocusGroupScope,
              dir: rootContext.dir,
              orientation: 'vertical',
              loop,
              currentTabStopId: currentItemId,
              onCurrentTabStopIdChange: setCurrentItemId,
              onEntryFocus: composeEventHandlers(onEntryFocus, (event) => {
                if (!rootContext.isUsingKeyboardRef.current) event.preventDefault();
              }),
              preventScrollOnEntryFocus: true,
              children: jsx(PopperPrimitive.Content, {
                role: 'menu',
                'aria-orientation': 'vertical',
                'data-state': getOpenState(context.open),
                'data-radix-menu-content': '',
                dir: rootContext.dir,
                ...popperScope,
                ...contentProps,
                ref: composedRefs,
                style: { outline: 'none', ...contentProps.style },
                onKeyDown: composeEventHandlers(tracking.onKeyDown, (event) => {
                  const isKeyDownInside = event.currentTarget.contains(event.target);
                  const isModifierKey = event.ctrlKey || event.altKey || event.metaKey;
                  const isCharacterKey = event.key.length === 1;
                  if (isKeyDownInside) {
                    if (event.key === 'Tab') event.preventDefault();
                    if (!isModifierKey && isCharacterKey) handleTypeaheadSearch(event.key);
                  }
                  const content = contentRef.current;
                  if (event.target !== content) return;
                  if (!FIRST_LAST_KEYS.includes(event.key)) return;
                  event.preventDefault();
                  const items = getItems().filter((item) => !item.disabled);
                  const candidateNodes = items.map((item) => item.ref.current);
                  if (LAST_KEYS.includes(event.key)) candidateNodes.reverse();
                  focusFirst(candidateNodes);
                }),
                onBlur: composeEventHandlers(props.onBlur, (event) => {
                  if (!event.currentTarget.contains(event.target)) {
                    clearTimeout(timerRef.current);
                    searchRef.current = '';
                  }
                }),
                onPointerDown: tracking.onPointerDown,
                onPointerMove: composeEventHandlers(
                  tracking.onPointerMove,
                  whenMouse((event) => {
                    const target = event.target;
                    const pointerXHasChanged = lastPointerXRef.current !== event.clientX;
                    if (event.currentTarget.contains(target) && pointerXHasChanged) {
                      pointerDirRef.current = event.clientX > lastPointerXRef.current ? 'right' : 'left';
                      lastPointerXRef.current = event.clientX;
                    }
                  }),
                ),
              }),
            }),
          }),
        }),
      }),
    }),
  });
});

export const MenuGroup = React.forwardRef(function MenuGroup(props, forwardedRef) {
  const { __scopeMenu, ...groupProps } = props;
  return jsx(Primitive.div, { role: 'group', ...groupProps, ref: forwardedRef });
});

export const MenuLabel = React.forwardRef(function MenuLabel(props, forwardedRef) {
  const { __scopeMenu, ...labelProps } = props;
  return jsx(Primitive.div, { ...labelProps, ref: forwardedRef });
});

const ITEM_NAME = 'MenuItem';
const ITEM_SELECT = 'menu.itemSelect';

/** The event `onSelect` gets: the published CustomEvent's type, target and cancelation. */
function itemSelectEvent(target) {
  let prevented = false;
  return {
    type: ITEM_SELECT,
    target,
    currentTarget: target,
    bubbles: true,
    cancelable: true,
    detail: null,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}

export const MenuItem = React.forwardRef(function MenuItem(props, forwardedRef) {
  const { disabled = false, onSelect, ...itemProps } = props;
  const ref = React.useRef(null);
  const rootContext = useMenuRootContext(ITEM_NAME, props.__scopeMenu);
  const contentContext = useMenuContentContext(ITEM_NAME, props.__scopeMenu);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  const isPointerDownRef = React.useRef(false);
  const handleSelect = () => {
    const menuItem = ref.current;
    if (!disabled && menuItem) {
      const event = itemSelectEvent(menuItem);
      onSelect?.(event);
      if (event.defaultPrevented) isPointerDownRef.current = false;
      else rootContext.onClose();
    }
  };
  // The item's click handler: what `element.click()` runs on the web.
  const onClick = composeEventHandlers(props.onClick, handleSelect);
  return jsx(MenuItemImpl, {
    ...itemProps,
    ref: composedRefs,
    disabled,
    onClick,
    onPointerDown: (event) => {
      props.onPointerDown?.(event);
      isPointerDownRef.current = true;
    },
    onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
      // A press that started outside the item (on the trigger) and ends on it selects it.
      if (!isPointerDownRef.current) onClick(event);
    }),
    onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
      if (disabled || event.target !== event.currentTarget) return;
      const isTypingAhead = contentContext.searchRef.current !== '';
      if (isTypingAhead && event.key === ' ') return;
      if (SELECTION_KEYS.includes(event.key)) {
        onClick(event);
        event.preventDefault();
      }
    }),
  });
});

/** The text of rendered children, as `textContent` reads it. */
function textOf(children) {
  if (children == null || typeof children === 'boolean') return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(textOf).join('');
  if (React.isValidElement(children)) return textOf(children.props?.children);
  return '';
}

const MenuItemImpl = React.forwardRef(function MenuItemImpl(props, forwardedRef) {
  const { __scopeMenu, disabled = false, textValue, ...itemProps } = props;
  const contentContext = useMenuContentContext(ITEM_NAME, __scopeMenu);
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu);
  const [isFocused, setIsFocused] = React.useState(false);
  const textContent = textOf(itemProps.children).trim();
  return jsx(Collection.ItemSlot, {
    scope: __scopeMenu,
    disabled,
    textValue: textValue ?? textContent,
    children: jsx(RovingFocusGroup.Item, {
      asChild: true,
      ...rovingFocusGroupScope,
      focusable: !disabled,
      children: jsx(Primitive.div, {
        role: 'menuitem',
        'data-highlighted': isFocused ? '' : undefined,
        'aria-disabled': disabled || undefined,
        'data-disabled': disabled ? '' : undefined,
        ...itemProps,
        ref: forwardedRef,
        onPointerMove: composeEventHandlers(
          props.onPointerMove,
          whenMouse((event) => {
            if (disabled) {
              contentContext.onItemLeave(event);
            } else {
              contentContext.onItemEnter(event);
              if (!event.defaultPrevented) event.currentTarget.focus({ preventScroll: true });
            }
          }),
        ),
        onPointerLeave: composeEventHandlers(
          props.onPointerLeave,
          whenMouse((event) => contentContext.onItemLeave(event)),
        ),
        onFocus: composeEventHandlers(props.onFocus, () => setIsFocused(true)),
        onBlur: composeEventHandlers(props.onBlur, () => setIsFocused(false)),
      }),
    }),
  });
});

export const MenuCheckboxItem = React.forwardRef(function MenuCheckboxItem(props, forwardedRef) {
  const { checked = false, onCheckedChange, ...checkboxItemProps } = props;
  return jsx(ItemIndicatorProvider, {
    scope: props.__scopeMenu,
    checked,
    children: jsx(MenuItem, {
      role: 'menuitemcheckbox',
      'aria-checked': isIndeterminate(checked) ? 'mixed' : checked,
      ...checkboxItemProps,
      ref: forwardedRef,
      'data-state': getCheckedState(checked),
      onSelect: composeEventHandlers(
        checkboxItemProps.onSelect,
        () => onCheckedChange?.(isIndeterminate(checked) ? true : !checked),
        { checkForDefaultPrevented: false },
      ),
    }),
  });
});

const RADIO_GROUP_NAME = 'MenuRadioGroup';
const [RadioGroupProvider, useRadioGroupContext] = createMenuContext(RADIO_GROUP_NAME, {
  value: undefined,
  onValueChange: () => {},
});
export const MenuRadioGroup = React.forwardRef(function MenuRadioGroup(props, forwardedRef) {
  const { value, onValueChange, ...groupProps } = props;
  const handleValueChange = useCallbackRef(onValueChange);
  return jsx(RadioGroupProvider, {
    scope: props.__scopeMenu,
    value,
    onValueChange: handleValueChange,
    children: jsx(MenuGroup, { ...groupProps, ref: forwardedRef }),
  });
});

const RADIO_ITEM_NAME = 'MenuRadioItem';
export const MenuRadioItem = React.forwardRef(function MenuRadioItem(props, forwardedRef) {
  const { value, ...radioItemProps } = props;
  const context = useRadioGroupContext(RADIO_ITEM_NAME, props.__scopeMenu);
  const checked = value === context.value;
  return jsx(ItemIndicatorProvider, {
    scope: props.__scopeMenu,
    checked,
    children: jsx(MenuItem, {
      role: 'menuitemradio',
      'aria-checked': checked,
      ...radioItemProps,
      ref: forwardedRef,
      'data-state': getCheckedState(checked),
      onSelect: composeEventHandlers(radioItemProps.onSelect, () => context.onValueChange?.(value), {
        checkForDefaultPrevented: false,
      }),
    }),
  });
});

const ITEM_INDICATOR_NAME = 'MenuItemIndicator';
const [ItemIndicatorProvider, useItemIndicatorContext] = createMenuContext(ITEM_INDICATOR_NAME, { checked: false });
export const MenuItemIndicator = React.forwardRef(function MenuItemIndicator(props, forwardedRef) {
  const { __scopeMenu, forceMount, ...itemIndicatorProps } = props;
  const indicatorContext = useItemIndicatorContext(ITEM_INDICATOR_NAME, __scopeMenu);
  return jsx(Presence, {
    present: forceMount || isIndeterminate(indicatorContext.checked) || indicatorContext.checked === true,
    children: jsx(Primitive.span, {
      ...itemIndicatorProps,
      ref: forwardedRef,
      'data-state': getCheckedState(indicatorContext.checked),
    }),
  });
});

export const MenuSeparator = React.forwardRef(function MenuSeparator(props, forwardedRef) {
  const { __scopeMenu, ...separatorProps } = props;
  return jsx(Primitive.div, { role: 'separator', 'aria-orientation': 'horizontal', ...separatorProps, ref: forwardedRef });
});

export const MenuArrow = React.forwardRef(function MenuArrow(props, forwardedRef) {
  const { __scopeMenu, ...arrowProps } = props;
  const popperScope = usePopperScope(__scopeMenu);
  return jsx(PopperPrimitive.Arrow, { ...popperScope, ...arrowProps, ref: forwardedRef });
});

const SUB_NAME = 'MenuSub';
const [MenuSubProvider, useMenuSubContext] = createMenuContext(SUB_NAME);
export const MenuSub = (props) => {
  const { __scopeMenu, children, open = false, onOpenChange } = props;
  const parentMenuContext = useMenuContext(SUB_NAME, __scopeMenu);
  const popperScope = usePopperScope(__scopeMenu);
  const [trigger, setTrigger] = React.useState(null);
  const [content, setContent] = React.useState(null);
  const handleOpenChange = useCallbackRef(onOpenChange);
  React.useEffect(() => {
    if (parentMenuContext.open === false) handleOpenChange(false);
    return () => handleOpenChange(false);
  }, [parentMenuContext.open, handleOpenChange]);
  return jsx(PopperPrimitive.Root, {
    ...popperScope,
    children: jsx(MenuProvider, {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: jsx(MenuSubProvider, {
        scope: __scopeMenu,
        contentId: useId(),
        triggerId: useId(),
        trigger,
        onTriggerChange: setTrigger,
        children,
      }),
    }),
  });
};

const SUB_TRIGGER_NAME = 'MenuSubTrigger';
export const MenuSubTrigger = React.forwardRef(function MenuSubTrigger(props, forwardedRef) {
  const context = useMenuContext(SUB_TRIGGER_NAME, props.__scopeMenu);
  const rootContext = useMenuRootContext(SUB_TRIGGER_NAME, props.__scopeMenu);
  const subContext = useMenuSubContext(SUB_TRIGGER_NAME, props.__scopeMenu);
  const contentContext = useMenuContentContext(SUB_TRIGGER_NAME, props.__scopeMenu);
  const openTimerRef = React.useRef(null);
  const { pointerGraceTimerRef, onPointerGraceIntentChange } = contentContext;
  const scope = { __scopeMenu: props.__scopeMenu };
  const clearOpenTimer = React.useCallback(() => {
    if (openTimerRef.current) clearTimeout(openTimerRef.current);
    openTimerRef.current = null;
  }, []);
  React.useEffect(() => clearOpenTimer, [clearOpenTimer]);
  React.useEffect(() => {
    const pointerGraceTimer = pointerGraceTimerRef.current;
    return () => {
      clearTimeout(pointerGraceTimer);
      onPointerGraceIntentChange(null);
    };
  }, [pointerGraceTimerRef, onPointerGraceIntentChange]);
  const composedRefs = useComposedRefs(forwardedRef, subContext.onTriggerChange);
  return jsx(MenuAnchor, {
    asChild: true,
    ...scope,
    children: jsx(MenuItemImpl, {
      id: subContext.triggerId,
      'aria-haspopup': 'menu',
      'aria-expanded': context.open,
      'aria-controls': context.open ? subContext.contentId : undefined,
      'data-state': getOpenState(context.open),
      ...props,
      ref: composedRefs,
      onClick: (event) => {
        props.onClick?.(event);
        if (props.disabled || event.defaultPrevented) return;
        event.currentTarget.focus();
        if (!context.open) context.onOpenChange(true);
      },
      onPointerMove: composeEventHandlers(
        props.onPointerMove,
        whenMouse((event) => {
          contentContext.onItemEnter(event);
          if (event.defaultPrevented) return;
          if (!props.disabled && !context.open && !openTimerRef.current) {
            contentContext.onPointerGraceIntentChange(null);
            openTimerRef.current = setTimeout(() => {
              context.onOpenChange(true);
              clearOpenTimer();
            }, 100);
          }
        }),
      ),
      onPointerLeave: composeEventHandlers(
        props.onPointerLeave,
        whenMouse((event) => {
          clearOpenTimer();
          const contentRect = context.content?.getBoundingClientRect();
          if (contentRect) {
            const side = context.content?.dataset.side;
            const rightSide = side === 'right';
            const bleed = rightSide ? -5 : 5;
            const contentNearEdge = contentRect[rightSide ? 'left' : 'right'];
            const contentFarEdge = contentRect[rightSide ? 'right' : 'left'];
            contentContext.onPointerGraceIntentChange({
              area: [
                { x: event.clientX + bleed, y: event.clientY },
                { x: contentNearEdge, y: contentRect.top },
                { x: contentFarEdge, y: contentRect.top },
                { x: contentFarEdge, y: contentRect.bottom },
                { x: contentNearEdge, y: contentRect.bottom },
              ],
              side,
            });
            clearTimeout(pointerGraceTimerRef.current);
            pointerGraceTimerRef.current = setTimeout(() => contentContext.onPointerGraceIntentChange(null), 300);
          } else {
            contentContext.onTriggerLeave(event);
            if (event.defaultPrevented) return;
            contentContext.onPointerGraceIntentChange(null);
          }
        }),
      ),
      onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
        if (props.disabled || event.target !== event.currentTarget) return;
        const isTypingAhead = contentContext.searchRef.current !== '';
        if (isTypingAhead && event.key === ' ') return;
        if (SUB_OPEN_KEYS[rootContext.dir].includes(event.key)) {
          context.onOpenChange(true);
          context.content?.focus();
          event.preventDefault();
        }
      }),
    }),
  });
});

const SUB_CONTENT_NAME = 'MenuSubContent';
export const MenuSubContent = React.forwardRef(function MenuSubContent(props, forwardedRef) {
  const portalContext = usePortalContext(CONTENT_NAME, props.__scopeMenu);
  const { forceMount = portalContext.forceMount, align = 'start', ...subContentProps } = props;
  const context = useMenuContext(CONTENT_NAME, props.__scopeMenu);
  const rootContext = useMenuRootContext(CONTENT_NAME, props.__scopeMenu);
  const subContext = useMenuSubContext(SUB_CONTENT_NAME, props.__scopeMenu);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  return jsx(Collection.Provider, {
    scope: props.__scopeMenu,
    children: jsx(Presence, {
      present: forceMount || context.open,
      children: jsx(Collection.Slot, {
        scope: props.__scopeMenu,
        children: jsx(MenuContentImpl, {
          id: subContext.contentId,
          'aria-labelledby': subContext.triggerId,
          ...subContentProps,
          ref: composedRefs,
          align,
          side: rootContext.dir === Direction.RTL ? 'left' : 'right',
          disableOutsidePointerEvents: false,
          disableOutsideScroll: false,
          trapFocus: false,
          onOpenAutoFocus: (event) => {
            if (rootContext.isUsingKeyboardRef.current) ref.current?.focus();
            event.preventDefault();
          },
          onCloseAutoFocus: (event) => event.preventDefault(),
          onFocusOutside: composeEventHandlers(props.onFocusOutside, (event) => {
            if (event.target !== subContext.trigger) context.onOpenChange(false);
          }),
          onEscapeKeyDown: composeEventHandlers(props.onEscapeKeyDown, (event) => {
            rootContext.onClose();
            event.preventDefault();
          }),
          onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
            const isKeyDownInside = event.currentTarget.contains(event.target);
            const isCloseKey = SUB_CLOSE_KEYS[rootContext.dir].includes(event.key);
            if (isKeyDownInside && isCloseKey) {
              context.onOpenChange(false);
              subContext.trigger?.focus();
              event.preventDefault();
            }
          }),
        }),
      }),
    }),
  });
});

function getOpenState(open) {
  return open ? 'open' : 'closed';
}
function isIndeterminate(checked) {
  return checked === 'indeterminate';
}
function getCheckedState(checked) {
  return isIndeterminate(checked) ? 'indeterminate' : checked ? 'checked' : 'unchecked';
}
function focusFirst(candidates) {
  const PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (const candidate of candidates) {
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT) return;
    candidate.focus();
    if (document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT) return;
  }
}
function wrapArray(array, startIndex) {
  return array.map((_, index) => array[(startIndex + index) % array.length]);
}
function getNextMatch(values, search, currentMatch) {
  const isRepeated = search.length > 1 && Array.from(search).every((char) => char === search[0]);
  const normalizedSearch = isRepeated ? search[0] : search;
  const currentMatchIndex = currentMatch ? values.indexOf(currentMatch) : -1;
  let wrappedValues = wrapArray(values, Math.max(currentMatchIndex, 0));
  const excludeCurrentMatch = normalizedSearch.length === 1;
  if (excludeCurrentMatch) wrappedValues = wrappedValues.filter((v) => v !== currentMatch);
  const nextMatch = wrappedValues.find((value) => value.toLowerCase().startsWith(normalizedSearch.toLowerCase()));
  return nextMatch !== currentMatch ? nextMatch : undefined;
}
function isPointInPolygon(point, polygon) {
  const { x, y } = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x,
      yi = polygon[i].y,
      xj = polygon[j].x,
      yj = polygon[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function isPointerInGraceArea(event, area) {
  if (!area) return false;
  return isPointInPolygon({ x: event.clientX, y: event.clientY }, area);
}
function whenMouse(handler) {
  return (event) => (event.pointerType === 'mouse' ? handler(event) : undefined);
}

export {
  MenuAnchor as Anchor,
  MenuArrow as Arrow,
  MenuCheckboxItem as CheckboxItem,
  MenuContent as Content,
  MenuGroup as Group,
  MenuItem as Item,
  MenuItemIndicator as ItemIndicator,
  MenuLabel as Label,
  MenuPortal as Portal,
  MenuRadioGroup as RadioGroup,
  MenuRadioItem as RadioItem,
  Menu as Root,
  MenuSeparator as Separator,
  MenuSub as Sub,
  MenuSubContent as SubContent,
  MenuSubTrigger as SubTrigger,
};
