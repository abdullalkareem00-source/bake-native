import { useEffect, useState } from 'octane';
import { cn } from '@octanejs/shadcn/cn';
import { SHOWN_FLEX, usePopover } from './anchor.tsrx';
import { modalFocus } from './focus-scope.js';
import { presence } from './presence.ts';
import { lockPageScroll } from './scroll-lock.ts';

// @octanejs/shadcn Sheet (radix base), and the bottom side as the Drawer, without the Radix
// primitive: like Dialog (dialog.tsrx), a `popover="auto"` in the top layer with its
// `::backdrop` as the scrim; a press on the scrim or Escape closes it.
// Adapted: the side variants keep upstream's insets, widths and borders. No box-shadow and no
// backdrop blur (not drawn on every native target), a 40% black scrim; the panel slides in with
// `bake-slide-right` / `bake-slide-left` / `bake-slide-up` (tailwind.css), not tw-animate-css, and
// slides out (`bake-slide-*-out`) before it is hidden (presence.ts, Radix Presence). The
// bottom side has the drawer's handle bar and rounded top corners (shadcn's Drawer, vaul).
export function Sheet(props) @{
  const side = props.side ?? 'right';
  const exit = side === 'right' ? 'bake-slide-right-out' : side === 'left' ? 'bake-slide-left-out' : 'bake-slide-down-out';
  const [mounted, setMounted] = useState(props.open);
  useEffect(() => {
    if (props.open) setMounted(true);
  }, [props.open]);
  const p = presence(props.open, mounted, setMounted, exit);
  const closing = p.state === 'closed';
  const [ref, onToggle] = usePopover(props.open, props.onOpenChange, undefined, p.present);
  useEffect(() => (props.open ? modalFocus(ref.current) : undefined), [props.open]);
  // The page behind does not scroll while it is open (Radix's RemoveScroll).
  useEffect(() => (props.open ? lockPageScroll() : undefined), [props.open]);
  <div
    popover="auto"
    ref={ref}
    onToggle={onToggle}
    role="dialog"
    aria-modal="true"
    aria-label={props['aria-label']}
    aria-labelledby={props['aria-labelledby']}
    aria-describedby={props['aria-describedby']}
    data-slot="sheet-content"
    data-side={side}
    data-state={p.state}
    onAnimationEnd={p.onAnimationEnd}
    class={cn(
      'm-0 flex-col gap-4 overflow-visible border-0 bg-popover p-0 text-sm text-popover-foreground backdrop:bg-[rgba(0,0,0,0.4)] dark:backdrop:bg-[rgba(0,0,0,0.65)]',
      side === 'right' ? 'inset-y-0 right-0 left-auto h-full w-3/4 border-l pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-sm' : '',
      side === 'left' ? 'inset-y-0 left-0 right-auto h-full w-3/4 border-r pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:max-w-xs' : '',
      SHOWN_FLEX,
      side === 'bottom' ? 'inset-x-0 top-auto bottom-0 mx-auto max-h-[80%] w-full max-w-lg rounded-t-xl border-t pb-[env(safe-area-inset-bottom)]' : '',
      closing ? exit : side === 'right' ? 'bake-slide-right' : side === 'left' ? 'bake-slide-left' : 'bake-slide-up',
      props.class,
    )}
  >
    @if (side === 'bottom') {
      <div class="mx-auto mt-3 h-1.5 w-[100px] shrink-0 rounded-full bg-muted" />
    }
    {props.children}
  </div>
}

export function SheetHeader(props) @{
  <div data-slot="sheet-header" class={cn('flex flex-col gap-0.5 p-4', props.class)}>
    {props.children}
  </div>
}

export function SheetFooter(props) @{
  <div data-slot="sheet-footer" class={cn('mt-auto flex flex-col gap-2 p-4', props.class)}>
    {props.children}
  </div>
}

export function SheetTitle(props) @{
  <div data-slot="sheet-title" id={props.id} class={cn('text-base font-medium text-foreground', props.class)}>
    {props.children}
  </div>
}

export function SheetDescription(props) @{
  <div data-slot="sheet-description" id={props.id} class={cn('text-sm text-muted-foreground', props.class)}>
    {props.children}
  </div>
}
