import { useEffect, useState } from 'octane';
import { cn } from '@octanejs/shadcn/cn';
import { SHOWN_FLEX, usePopover } from './anchor.tsrx';
import { modalFocus } from './focus-scope.js';
import { presence } from './presence.ts';
import { lockPageScroll } from './scroll-lock.ts';

// @octanejs/shadcn Dialog (radix base) without the Radix primitive: the screen owns `open`, and
// the dialog is a `popover="auto"` (anchor.tsrx's usePopover) rendered next to what opens it.
// The top layer paints it above the whole page wherever it is in the tree, so no portal and no
// overlay layer at the app root; its `::backdrop` is the scrim. A press on the scrim (outside the
// dialog) or Escape closes it (light dismiss), as Radix does.
//
// Adapted from upstream:
// - Centered the way the popover UA style does it (inset: 0, auto margins: `m-auto` again,
//   Tailwind's preflight zeroes them; fit-content height)
//   instead of `top-1/2 left-1/2` plus a -50% translate, `calc(100% - 2rem)` wide at most.
// - No backdrop blur (backdrop-filter is not a native property), so the scrim is 40% black (a
//   literal rgba: the Tailwind black-at-40 utility is a color-mix native rejects) instead of 10%;
//   no box-shadow outline (not on Android: css-effects-host), a `border` instead; no
//   tw-animate-css classes: `bake-pop` / `bake-pop-out` (tailwind.css) animate opacity and
//   transform, which every target animates. Closing keeps the popover shown until `bake-pop-out`
//   ends (presence.ts, Radix Presence).
// - The page behind does not scroll while it is open: body's overflow is hidden (scroll-lock.ts,
//   Radix's RemoveScroll), the same code on the web and on native targets.
// - Focus moves in when it opens, Tab stays inside and closing returns the focus: the core on
//   native targets (aria-modal), modalFocus (focus-scope.js) on the web, run after the popover
//   is shown (a hidden popover takes no focus).
export function Dialog(props) @{
  const [mounted, setMounted] = useState(props.open);
  useEffect(() => {
    if (props.open) setMounted(true);
  }, [props.open]);
  const p = presence(props.open, mounted, setMounted, 'bake-pop-out');
  const [ref, onToggle] = usePopover(props.open, props.onOpenChange, undefined, p.present);
  useEffect(() => (props.open ? modalFocus(ref.current) : undefined), [props.open]);
  // The page behind does not scroll while it is open (Radix's RemoveScroll).
  useEffect(() => (props.open ? lockPageScroll() : undefined), [props.open]);
  <div
    popover="auto"
    ref={ref}
    onToggle={onToggle}
    role={props.role ?? 'dialog'}
    aria-modal="true"
    aria-label={props['aria-label']}
    aria-labelledby={props['aria-labelledby']}
    aria-describedby={props['aria-describedby']}
    data-slot="dialog-content"
    data-state={p.state}
    onAnimationEnd={p.onAnimationEnd}
    class={cn(
      p.state === 'open' ? 'bake-pop' : 'bake-pop-out',
      'm-auto w-[calc(100%-2rem)] max-w-sm flex-col gap-4 overflow-visible rounded-xl border border-foreground/10 bg-popover p-4 text-sm text-popover-foreground backdrop:bg-[rgba(0,0,0,0.4)] dark:backdrop:bg-[rgba(0,0,0,0.65)]',
      SHOWN_FLEX,
      props.class,
    )}
  >
    {props.children}
  </div>
}

export function DialogHeader(props) @{
  <div data-slot="dialog-header" class={cn('flex flex-col gap-2', props.class)}>
    {props.children}
  </div>
}

// Upstream's footer bleeds to the content edges with -mx-4 -mb-4 and a muted band.
export function DialogFooter(props) @{
  <div data-slot="dialog-footer" class={cn('-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end', props.class)}>
    {props.children}
  </div>
}

export function DialogTitle(props) @{
  <div data-slot="dialog-title" id={props.id} class={cn('text-base leading-none font-medium', props.class)}>
    {props.children}
  </div>
}

export function DialogDescription(props) @{
  <div data-slot="dialog-description" id={props.id} class={cn('text-sm text-muted-foreground', props.class)}>
    {props.children}
  </div>
}

/** The ✕ in the content's top-right corner (upstream's DialogClose with showCloseButton). A
 *  <div role="button">: the Rust core does not draw element children (the icon) of a <button>. */
export function DialogClose(props) @{
  <div
    role="button"
    tabindex="0"
    data-slot="dialog-close"
    aria-label="Close"
    class="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    onClick={props.onClick}
  >
    <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  </div>
}
