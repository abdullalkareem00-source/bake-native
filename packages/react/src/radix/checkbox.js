// @radix-ui/react-checkbox on native targets: the published <button role="checkbox"> and its
// indicator, without the hidden form input (form-control.js). `name`, `form` and `value` only
// feed that input and are refused.
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { Presence } from '@radix-ui/react-presence';
import { Primitive } from '@radix-ui/react-primitive';
import { jsx } from 'react/jsx-runtime';
import { getState, isIndeterminate, rejectFormProps } from './form-control.js';

const CHECKBOX_NAME = 'Checkbox';
const [createCheckboxContext, createCheckboxScope] = createContextScope(CHECKBOX_NAME);
const [CheckboxProvider, useCheckboxContext] = createCheckboxContext(CHECKBOX_NAME);

export const Checkbox = React.forwardRef(function Checkbox(props, forwardedRef) {
  rejectFormProps(CHECKBOX_NAME, props, ['name', 'form', 'value']);
  const {
    __scopeCheckbox,
    checked: checkedProp,
    defaultChecked,
    required,
    disabled,
    onCheckedChange,
    onKeyDown,
    onClick,
    ...checkboxProps
  } = props;
  const [checked, setChecked] = useControllableState({
    prop: checkedProp,
    defaultProp: defaultChecked ?? false,
    onChange: onCheckedChange,
    caller: CHECKBOX_NAME,
  });
  return jsx(CheckboxProvider, {
    scope: __scopeCheckbox,
    checked,
    disabled,
    children: jsx(Primitive.button, {
      type: 'button',
      role: 'checkbox',
      'aria-checked': isIndeterminate(checked) ? 'mixed' : checked,
      'aria-required': required,
      'data-state': getState(checked),
      'data-disabled': disabled ? '' : undefined,
      disabled,
      ...checkboxProps,
      ref: forwardedRef,
      // WAI-ARIA: a checkbox toggles on Space, not Enter.
      onKeyDown: composeEventHandlers(onKeyDown, (event) => {
        if (event.key === 'Enter') event.preventDefault();
      }),
      onClick: composeEventHandlers(onClick, () => {
        setChecked((prev) => (isIndeterminate(prev) ? true : !prev));
      }),
    }),
  });
});
Checkbox.displayName = CHECKBOX_NAME;

const INDICATOR_NAME = 'CheckboxIndicator';
export const CheckboxIndicator = React.forwardRef(function CheckboxIndicator(props, forwardedRef) {
  const { __scopeCheckbox, forceMount, ...indicatorProps } = props;
  const context = useCheckboxContext(INDICATOR_NAME, __scopeCheckbox);
  return jsx(Presence, {
    present: forceMount || isIndeterminate(context.checked) || context.checked === true,
    children: jsx(Primitive.span, {
      'data-state': getState(context.checked),
      'data-disabled': context.disabled ? '' : undefined,
      ...indicatorProps,
      ref: forwardedRef,
      style: { pointerEvents: 'none', ...props.style },
    }),
  });
});
CheckboxIndicator.displayName = INDICATOR_NAME;

export const Root = Checkbox;
export const Indicator = CheckboxIndicator;
export { createCheckboxScope };
