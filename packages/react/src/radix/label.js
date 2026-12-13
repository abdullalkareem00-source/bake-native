// @radix-ui/react-label on native targets. Avoids onMouseDown (browsers use it to cancel text
// selection on rapid double-clicks; native <label htmlFor="..."> activates its control directly).
import { forwardRef } from 'react';
import { jsx } from 'react/jsx-runtime';
import { Primitive } from '@radix-ui/react-primitive';

export const Label = forwardRef(function Label(props, forwardedRef) {
  return jsx(Primitive.label, { ...props, ref: forwardedRef });
});
Label.displayName = 'Label';

export const Root = Label;
