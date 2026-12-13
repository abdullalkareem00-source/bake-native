// @radix-ui/react-switch on native targets: the published <button role="switch"> and its thumb,
// without the hidden form input (form-control.js). `name`, `form` and `value` only feed that
// input and are refused.
import * as React from 'react';
import { composeEventHandlers } from '@radix-ui/primitive';
import { createContextScope } from '@radix-ui/react-context';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { Primitive } from '@radix-ui/react-primitive';
import { jsx } from 'react/jsx-runtime';
import { getState, rejectFormProps } from './form-control.js';

const SWITCH_NAME = 'Switch';
const [createSwitchContext, createSwitchScope] = createContextScope(SWITCH_NAME);
const [SwitchProvider, useSwitchContext] = createSwitchContext(SWITCH_NAME);

export const Switch = React.forwardRef(function Switch(props, forwardedRef) {
  rejectFormProps(SWITCH_NAME, props, ['name', 'form', 'value']);
  const {
    __scopeSwitch,
    checked: checkedProp,
    defaultChecked,
    required,
    disabled,
    onCheckedChange,
    onClick,
    ...switchProps
  } = props;
  const [checked, setChecked] = useControllableState({
    prop: checkedProp,
    defaultProp: defaultChecked ?? false,
    onChange: onCheckedChange,
    caller: SWITCH_NAME,
  });
  return jsx(SwitchProvider, {
    scope: __scopeSwitch,
    checked,
    disabled,
    children: jsx(Primitive.button, {
      type: 'button',
      role: 'switch',
      'aria-checked': checked,
      'aria-required': required,
      'data-state': getState(checked),
      'data-disabled': disabled ? '' : undefined,
      disabled,
      ...switchProps,
      ref: forwardedRef,
      onClick: composeEventHandlers(onClick, () => setChecked((prev) => !prev)),
    }),
  });
});
Switch.displayName = SWITCH_NAME;

const THUMB_NAME = 'SwitchThumb';
export const SwitchThumb = React.forwardRef(function SwitchThumb(props, forwardedRef) {
  const { __scopeSwitch, ...thumbProps } = props;
  const context = useSwitchContext(THUMB_NAME, __scopeSwitch);
  return jsx(Primitive.span, {
    'data-state': getState(context.checked),
    'data-disabled': context.disabled ? '' : undefined,
    ...thumbProps,
    ref: forwardedRef,
  });
});
SwitchThumb.displayName = THUMB_NAME;

export const Root = Switch;
export const Thumb = SwitchThumb;
export { createSwitchScope };
