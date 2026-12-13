import { useEffect, useId, useRef } from 'octane';
import { cn } from '@octanejs/shadcn/cn';

// What Radix does with a portal and floating-ui, done with web standards that every target has:
//
// - The top layer (the Popover API). A popup is an element with `popover="auto"` (menus,
//   popovers, dialogs, sheets: light dismiss and Escape close it) or `popover="manual"` (the
//   tooltip, the toaster), rendered where it belongs (next to its trigger) and shown with
//   `togglePopover({ force, source })`. It paints above everything, whatever its ancestors'
//   stacking, overflow or position, so no overlay layer at the app root is needed.
// - CSS anchor positioning. The trigger gets an `anchor-name`; the popup sets `position-anchor`
//   and its insets with `anchor()` (below the trigger, start or end aligned) and flips above it
//   when there is no room below (`position-try-fallbacks: flip-block`).
//
// usePopover keeps the element in step with the screen's state: `open` shows or hides it, and
// a close the user did (a press outside, Escape: the `toggle` event with newState "closed")
// becomes onOpenChange(false). The trigger is the show's `source`, so pressing it again closes
// the popup instead of a light dismiss that the trigger's click would undo.

/** A dashed-ident anchor name unique to this component instance. */
export function useAnchorName() {
  return '--anchor-' + String(useId()).replace(/[^A-Za-z0-9_-]/g, '');
}

/** [ref for the popover element, its onToggle]: shows it while `open` (or, with `shown`, while
 *  its exit animation runs: presence.ts), hides it otherwise. A popover the user closed (light
 *  dismiss) is shown again for its exit animation, as Radix animates out on an outside press. */
export function usePopover(open, onOpenChange, source, shown = open) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.togglePopover) return;
    el.togglePopover({ force: !!shown, source: source?.current ?? undefined });
  }, [shown, open]);
  const onToggle = (e) => {
    if (e.newState === 'closed' && open) onOpenChange?.(false);
  };
  return [ref, onToggle];
}

/** Wraps a trigger: names it as an anchor (`name`), and is the `source` of the popup it opens
 *  (`sourceRef`). A context menu request (secondary click, or a touch held 500 ms) calls
 *  `onContextMenu`. */
export function Anchor(props) @{
  <div
    data-slot="anchor"
    ref={props.sourceRef}
    class={cn('flex', props.class)}
    style={{ anchorName: props.name }}
    onClick={props.onClick}
    onContextMenu={props.onContextMenu ? (e) => { e.preventDefault(); props.onContextMenu(); } : undefined}
    onPointerEnter={props.onHover ? () => props.onHover(true) : undefined}
    onPointerLeave={props.onHover ? () => props.onHover(false) : undefined}
  >
    {props.children}
  </div>
}

/** The inline style that puts a popup `gap` px below the anchor `name`, aligned to its start or
 *  end edge, above it when it does not fit below. */
export function anchored(name, align = 'start', gap = 4) {
  const style = { positionAnchor: name, top: 'calc(anchor(bottom) + ' + gap + 'px)', positionTryFallbacks: 'flip-block' };
  if (align === 'end') style.right = 'anchor(right)';
  else style.left = 'anchor(left)';
  return style;
}

/** Classes that undo the popover UA style (centered, a border, padding, canvas colors) and lay
 *  the popup out as a flex column while it is shown. Its `display` is set only while it is open:
 *  a plain `flex` would override the UA's `display: none` of a closed popover (on the web too). */
export const POPUP = 'inset-auto m-0 overflow-visible [&:popover-open]:flex';
export const SHOWN_FLEX = '[&:popover-open]:flex';
