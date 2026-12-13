import { cn } from '@octanejs/shadcn/cn';
import { POPUP, anchored, usePopover } from './anchor.tsrx';

// @octanejs/shadcn Popover (radix base) without the Radix primitive: a `popover="auto"` next to
// its trigger, anchored below it like DropdownMenu (dropdown-menu.tsrx); a press outside or
// Escape closes it. Upstream's class string except: no box-shadow outline but a border, no
// tw-animate-css.
export function Popover(props) @{
  const [ref, onToggle] = usePopover(props.open, props.onOpenChange, props.source);
  <div
    popover="auto"
    ref={ref}
    onToggle={onToggle}
    role="dialog"
    aria-label={props['aria-label']}
    data-slot="popover-content"
    data-state={props.open ? 'open' : 'closed'}
    class={cn('bake-drop w-72 flex-col gap-2.5 rounded-lg border border-foreground/10 bg-popover p-2.5 text-sm text-popover-foreground', POPUP, props.class)}
    style={anchored(props.anchor, props.align ?? 'start')}
  >
    {props.children}
  </div>
}

export function PopoverHeader(props) @{
  <div data-slot="popover-header" class="flex flex-col gap-0.5 text-sm">{props.children}</div>
}

export function PopoverTitle(props) @{
  <div data-slot="popover-title" class="font-medium">{props.children}</div>
}

export function PopoverDescription(props) @{
  <div data-slot="popover-description" class="text-muted-foreground">{props.children}</div>
}
