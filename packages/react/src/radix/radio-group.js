// @radix-ui/react-radio-group on native targets: the published role="radiogroup" on the roving
// focus group (roving-focus.js) and its <button role="radio"> items, without the hidden form
// input (form-control.js). `name` and `form` only feed that input and are refused.
//
// The published items listen for arrow keys on `document` and, when an arrow moved focus, select
// the newly focused item with `element.click()`. Native targets have neither: an arrow key on an
// item marks the group, and the item that receives focus next selects itself through the group's
// onValueChange (the item's own onClick does not run for an arrow selection, as no click
// happened). Any other key or a press clears the mark.
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { Primitive } from '@radix-ui/react-primitive';
import * as RovingFocusGroup from '@radix-ui/react-roving-focus';
import { createRovingFocusGroupScope } from '@radix-ui/react-roving-focus';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { useDirection } from '@radix-ui/react-direction';
import { Presence } from '@radix-ui/react-presence';
import { jsx } from 'react/jsx-runtime';
import { getState, rejectFormProps } from './form-control.js';

const ARROW_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const RADIO_GROUP_NAME = 'RadioGroup';
const [createRadioGroupContext, createRadioGroupScope] = createContextScope(RADIO_GROUP_NAME, [
  createRovingFocusGroupScope,
]);
const useRovingFocusGroupScope = createRovingFocusGroupScope();
const [RadioGroupProvider, useRadioGroupContext] = createRadioGroupContext(RADIO_GROUP_NAME);

export const RadioGroup = React.forwardRef(function RadioGroup(props, forwardedRef) {
  rejectFormProps(RADIO_GROUP_NAME, props, ['name', 'form']);
  const {
    __scopeRadioGroup,
    defaultValue,
    value: valueProp,
    required = false,
    disabled = false,
    orientation,
    dir,
    loop = true,
    onValueChange,
    ...groupProps
  } = props;
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeRadioGroup);
  const direction = useDirection(dir);
  const [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue ?? null,
    onChange: onValueChange,
    caller: RADIO_GROUP_NAME,
  });
  const arrowKeyRef = React.useRef(false);
  return jsx(RadioGroupProvider, {
    scope: __scopeRadioGroup,
    required,
    disabled,
    value,
    onValueChange: setValue,
    arrowKeyRef,
    children: jsx(RovingFocusGroup.Root, {
      asChild: true,
      ...rovingFocusGroupScope,
      orientation,
      dir: direction,
      loop,
      children: jsx(Primitive.div, {
        role: 'radiogroup',
        'aria-required': required,
        'aria-orientation': orientation,
        'data-disabled': disabled ? '' : undefined,
        dir: direction,
        ...groupProps,
        ref: forwardedRef,
      }),
    }),
  });
});
RadioGroup.displayName = RADIO_GROUP_NAME;

const ItemContext = React.createContext(null);

const ITEM_NAME = 'RadioGroupItem';
export const RadioGroupItem = React.forwardRef(function RadioGroupItem(props, forwardedRef) {
  const {
    __scopeRadioGroup,
    value,
    disabled: itemDisabled,
    onClick,
    onKeyDown,
    onFocus,
    onPointerDown,
    ...itemProps
  } = props;
  const context = useRadioGroupContext(ITEM_NAME, __scopeRadioGroup);
  const rovingFocusGroupScope = useRovingFocusGroupScope(__scopeRadioGroup);
  const disabled = context.disabled || itemDisabled;
  const checked = context.value === value;
  const check = () => {
    if (!checked) context.onValueChange(value);
  };
  return jsx(ItemContext.Provider, {
    value: { checked, disabled },
    children: jsx(RovingFocusGroup.Item, {
      asChild: true,
      ...rovingFocusGroupScope,
      focusable: !disabled,
      active: checked,
      children: jsx(Primitive.button, {
        type: 'button',
        role: 'radio',
        'aria-checked': checked,
        'data-state': getState(checked),
        'data-disabled': disabled ? '' : undefined,
        disabled,
        ...itemProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(onClick, check),
        onPointerDown: composeEventHandlers(onPointerDown, () => {
          context.arrowKeyRef.current = false;
        }),
        onKeyDown: composeEventHandlers(onKeyDown, (event) => {
          context.arrowKeyRef.current = ARROW_KEYS.includes(event.key);
          // WAI-ARIA: a radio checks on Space or an arrow key, not Enter.
          if (event.key === 'Enter') event.preventDefault();
        }),
        onFocus: composeEventHandlers(onFocus, () => {
          if (!context.arrowKeyRef.current) return;
          context.arrowKeyRef.current = false;
          check();
        }),
      }),
    }),
  });
});
RadioGroupItem.displayName = ITEM_NAME;

const INDICATOR_NAME = 'RadioGroupIndicator';
export const RadioGroupIndicator = React.forwardRef(function RadioGroupIndicator(props, forwardedRef) {
  const { __scopeRadioGroup, forceMount, ...indicatorProps } = props;
  const item = React.useContext(ItemContext);
  if (!item) throw new Error(`\`${INDICATOR_NAME}\` must be used within \`${ITEM_NAME}\``);
  return jsx(Presence, {
    present: forceMount || item.checked,
    children: jsx(Primitive.span, {
      'data-state': getState(item.checked),
      'data-disabled': item.disabled ? '' : undefined,
      ...indicatorProps,
      ref: forwardedRef,
    }),
  });
});
RadioGroupIndicator.displayName = INDICATOR_NAME;

export const Root = RadioGroup;
export const Item = RadioGroupItem;
export const Indicator = RadioGroupIndicator;
export { createRadioGroupScope };
