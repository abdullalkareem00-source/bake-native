// @radix-ui/react-tabs on native targets: the published tablist, tabs and panels on the roving
// focus group (roving-focus.js) and Presence (presence.js), with two differences.
// - A tab is selected on the press that starts on it. The published trigger listens for
//   `mousedown`, which native targets do not deliver: a mouse selects on `pointerdown` (primary
//   button, no Control key), as the web's mousedown does; touch and pen select on the press
//   (`click`), as the web's compatibility mousedown comes at the end of a tap. `onMouseDown` on a
//   trigger throws instead of being dropped.
// - The published panel that is selected when it mounts sets `animation-duration: 0s` inline for
//   its first frame, so its enter animation does not run on mount. Native targets take no
//   animation-duration through props bake build cannot read (checked-host.js): the panel keeps its
//   `data-state` and the class carries its animation. A panel with an animation of its own that
//   is selected when it mounts throws instead of animating on mount.
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { createRovingFocusGroupScope } from '@radix-ui/react-roving-focus';
import * as RovingFocusGroup from '@radix-ui/react-roving-focus';
import { Presence } from '@radix-ui/react-presence';
import { Primitive } from '@radix-ui/react-primitive';
import { useDirection } from '@radix-ui/react-direction';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { useId } from '@radix-ui/react-id';
import { jsx } from 'react/jsx-runtime';

const ActivationMode = { Automatic: 'automatic', Manual: 'manual' };
const TABS_NAME = 'Tabs';
const [createTabsContext, createTabsScope] = createContextScope(TABS_NAME, [createRovingFocusGroupScope]);
const useRovingFocusGroupScope = createRovingFocusGroupScope();
const [TabsProvider, useTabsContext] = createTabsContext(TABS_NAME);

export const Tabs = React.forwardRef(function Tabs(props, forwardedRef) {
  const {
    __scopeTabs,
    value: valueProp,
    onValueChange,
    defaultValue,
    orientation = 'horizontal',
    dir,
    activationMode = ActivationMode.Automatic,
    ...tabsProps
  } = props;
  const direction = useDirection(dir);
  const [value, setValue] = useControllableState({
    prop: valueProp,
    onChange: onValueChange,
    defaultProp: defaultValue ?? '',
    caller: TABS_NAME,
  });
  return jsx(TabsProvider, {
    scope: __scopeTabs,
    baseId: useId(),
    value,
    onValueChange: setValue,
    orientation,
    dir: direction,
    activationMode,
    children: jsx(Primitive.div, {
      dir: direction,
      'data-orientation': orientation,
      ...tabsProps,
      ref: forwardedRef,
    }),
  });
});

const TAB_LIST_NAME = 'TabsList';
export const TabsList = React.forwardRef(function TabsList(props, forwardedRef) {
  const { __scopeTabs, loop = true, ...listProps } = props;
  const context = useTabsContext(TAB_LIST_NAME, __scopeTabs);
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTabs);
  return jsx(RovingFocusGroup.Root, {
    asChild: true,
    ...rovingFocusGroupScope,
    orientation: context.orientation,
    dir: context.dir,
    loop,
    children: jsx(Primitive.div, {
      role: 'tablist',
      'aria-orientation': context.orientation,
      ...listProps,
      ref: forwardedRef,
    }),
  });
});

const TRIGGER_NAME = 'TabsTrigger';
export const TabsTrigger = React.forwardRef(function TabsTrigger(props, forwardedRef) {
  if (props.onMouseDown != null)
    throw new TypeError(
      `${TRIGGER_NAME}: \`onMouseDown\` is not supported on native targets: mouse compatibility events are not delivered. Instead: onPointerDown (event.pointerType is "mouse").`,
    );
  const { __scopeTabs, value, disabled = false, ...triggerProps } = props;
  const context = useTabsContext(TRIGGER_NAME, __scopeTabs);
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTabs);
  const triggerId = makeTriggerId(context.baseId, value);
  const contentId = makeContentId(context.baseId, value);
  const isSelected = value === context.value;
  // The pointer of the press in progress: a mouse selected on its pointerdown already.
  const pointerTypeRef = React.useRef('');
  return jsx(RovingFocusGroup.Item, {
    asChild: true,
    ...rovingFocusGroupScope,
    focusable: !disabled,
    active: isSelected,
    children: jsx(Primitive.button, {
      type: 'button',
      role: 'tab',
      'aria-selected': isSelected,
      'aria-controls': contentId,
      'data-state': isSelected ? 'active' : 'inactive',
      'data-disabled': disabled ? '' : undefined,
      disabled,
      id: triggerId,
      ...triggerProps,
      ref: forwardedRef,
      onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
        pointerTypeRef.current = event.pointerType ?? '';
        if (event.pointerType !== 'mouse') return;
        if (!disabled && event.button === 0 && !event.ctrlKey) {
          event.currentTarget.focus();
          context.onValueChange(value);
        } else {
          event.preventDefault();
        }
      }),
      onClick: composeEventHandlers(props.onClick, () => {
        const pointerType = pointerTypeRef.current;
        pointerTypeRef.current = '';
        if (!disabled && pointerType !== 'mouse') context.onValueChange(value);
      }),
      onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
        if (disabled || event.target !== event.currentTarget) return;
        if ([' ', 'Enter'].includes(event.key)) context.onValueChange(value);
      }),
      onFocus: composeEventHandlers(props.onFocus, () => {
        const isAutomaticActivation = context.activationMode !== ActivationMode.Manual;
        if (!isSelected && !disabled && isAutomaticActivation) context.onValueChange(value);
      }),
    }),
  });
});

const CONTENT_NAME = 'TabsContent';
export const TabsContent = React.forwardRef(function TabsContent(props, forwardedRef) {
  const { __scopeTabs, value, forceMount, children, ...contentProps } = props;
  const context = useTabsContext(CONTENT_NAME, __scopeTabs);
  const triggerId = makeTriggerId(context.baseId, value);
  const contentId = makeContentId(context.baseId, value);
  const isSelected = value === context.value;
  const mountedSelected = React.useRef(isSelected);
  const ref = React.useRef(null);
  const composedRefs = useComposedRefs(forwardedRef, ref);
  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!mountedSelected.current || !node) return;
    mountedSelected.current = false;
    let name = 'none';
    try {
      name = getComputedStyle(node).animationName || 'none';
    } catch (error) {
      // The first screen: nothing animates before it reached the core.
      if (error?.code === 'E_NO_LAYOUT') return;
      throw error;
    }
    if (name !== 'none')
      throw new TypeError(
        `${CONTENT_NAME}: the panel selected when the tabs mount runs the animation \`${name}\`, which the published Tabs stop on mount with an inline \`animation-duration: 0s\` that native targets do not take. Instead: animate the panel on [data-state=active] only after a change (for example from a parent's state), or leave the animation out of the first selected panel.`,
      );
  }, []);
  return jsx(Presence, {
    present: forceMount || isSelected,
    children: ({ present }) =>
      jsx(Primitive.div, {
        'data-state': isSelected ? 'active' : 'inactive',
        'data-orientation': context.orientation,
        role: 'tabpanel',
        'aria-labelledby': triggerId,
        hidden: !present,
        id: contentId,
        tabIndex: 0,
        ...contentProps,
        ref: composedRefs,
        children: present && children,
      }),
  });
});

const makeTriggerId = (baseId, value) => `${baseId}-trigger-${value}`;
const makeContentId = (baseId, value) => `${baseId}-content-${value}`;

export {
  TabsContent as Content,
  TabsList as List,
  Tabs as Root,
  TabsTrigger as Trigger,
  createTabsScope,
};
