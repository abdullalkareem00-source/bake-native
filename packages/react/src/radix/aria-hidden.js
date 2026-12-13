// aria-hidden on native targets. The published module marks every sibling of a modal with
// aria-hidden. The core does this for a rendered `role="dialog"` with `aria-modal="true"`:
// assistive technology reads only the dialog while it is open.
export function hideOthers() {
  return () => {};
}
