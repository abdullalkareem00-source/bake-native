// The native replacement for the hidden "BubbleInput" that @radix-ui/react-checkbox, -switch and
// -radio-group render next to their <button>. On the web that <input> exists so a surrounding
// <form> sees the value: it reads `window.HTMLInputElement.prototype`, dispatches a synthetic
// `click` Event and sizes itself with ResizeObserver. Native targets have no form submission, so
// the button alone is the control: role, aria-checked (with "mixed"), aria-required and the
// data-state attributes carry its state to the accessibility tree and to CSS, and the state
// changes through onCheckedChange / onValueChange. The props that only feed a form are refused
// instead of being dropped.

/** The form-only props a control may not take on native targets. */
export function rejectFormProps(component, props, names) {
  for (const name of names) {
    if (props[name] === undefined) continue;
    throw new Error(
      `${component}: \`${name}\` is not supported on native targets: it only reaches a <form> submission through the hidden input Radix renders on the web, and native targets submit no forms. Instead: read the state from onCheckedChange / onValueChange, or branch on import.meta.env.BAKE_TARGET.`,
    );
  }
}

export const isIndeterminate = (checked) => checked === 'indeterminate';

export const getState = (checked) => (isIndeterminate(checked) ? 'indeterminate' : checked ? 'checked' : 'unchecked');
