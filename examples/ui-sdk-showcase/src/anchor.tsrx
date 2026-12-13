import { useEffect, useId, useRef } from 'octane';

// Overlays with web standards every target has, in place of a portal and element geometry:
//
// - The top layer (the Popover API). A <Popup> is an element with `popover="auto"` (dialogs,
//   the sheet, the palette, menus: a press outside or Escape closes it) or `popover="manual"`
//   (the toaster), rendered where it belongs and shown with togglePopover({ force, source }). It
//   paints above the whole page wherever it is in the tree, so no overlay layer at the root.
//   A close the user did (its `toggle` event with newState "closed") calls onClose, which
//   dismisses the primitive (the overlay's scrim slot, the menu's close).
// - CSS anchor positioning. A menu's trigger gets an `anchor-name` (useAnchorName); the menu
//   sets `position-anchor` and sits under the trigger, end-aligned, above it when there is no
//   room below (styles.css `.menu`).

/** A dashed-ident anchor name unique to this component instance. */
export function useAnchorName() {
  return '--anchor-' + String(useId()).replace(/[^A-Za-z0-9_-]/g, '');
}

/** A popover shown while `open`; `source`: the ref of the element that opens it (a press on it
 *  does not light-dismiss, so its own click closes the popup). A change of `raise` shows an open
 *  popup again: it goes to the top of the top layer (the toaster, above a dialog opened since). */
export function Popup(props) @{
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.togglePopover) return;
    if (props.raise !== undefined && props.open) el.togglePopover(false);
    el.togglePopover({ force: !!props.open, source: props.source?.current ?? undefined });
  }, [props.open, props.raise]);
  <div
    popover={props.manual ? 'manual' : 'auto'}
    ref={ref}
    onToggle={(e) => {
      if (e.newState === 'closed' && props.open) props.onClose?.();
    }}
    class={props.class}
    style={props.style}
    role={props.role}
    aria-modal={props.modal ? 'true' : undefined}
    aria-label={props['aria-label']}
    aria-labelledby={props['aria-labelledby']}
    aria-describedby={props['aria-describedby']}
    aria-live={props['aria-live']}
  >
    {props.children}
  </div>
}
