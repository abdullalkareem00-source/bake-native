import { cn } from '@octanejs/shadcn/cn';
import { POPUP, anchored, usePopover } from './anchor.tsrx';

// @octanejs/shadcn DropdownMenu (radix base) without the Radix primitive. The screen owns whether
// the menu is open; the menu is a `popover="auto"` next to its trigger (anchor.tsrx): the top
// layer puts it above the page, CSS anchor positioning below the trigger (`anchor`: the
// trigger's anchor name, `source`: its ref), above it near the bottom of the screen. A press
// outside or Escape closes it (light dismiss), as Radix does on an outside pointerdown.
// Adapted: no portal, no floating-ui, no box-shadow outline (not drawn on Android) but a border,
// no hidden outline (its forced-colors fallback is a nested rule native rejects), no
// tw-animate-css (`bake-drop`). The menu is a role="menu" of <div role="menuitem" tabindex="0">s (a
// <div>: element children of a <button> were not drawn when this was written), as Radix renders
// it. The highlighted state is :hover / :focus (web and pointer hosts); Arrow-key roving focus is
// not implemented yet.
export function DropdownMenu(props) @{
  const [ref, onToggle] = usePopover(props.open, props.onOpenChange, props.source);
  <div
    popover="auto"
    ref={ref}
    onToggle={onToggle}
    role="menu"
    id={props.id}
    aria-label={props['aria-label']}
    data-slot="dropdown-menu-content"
    data-state={props.open ? 'open' : 'closed'}
    class={cn('bake-drop min-w-32 flex-col rounded-lg border border-foreground/10 bg-popover p-1 text-popover-foreground', POPUP, props.class)}
    style={anchored(props.anchor, props.align ?? 'start')}
  >
    {props.children}
  </div>
}

export function DropdownMenuItem(props) @{
  <div
    role={props.role ?? 'menuitem'}
    tabindex="0"
    aria-checked={props.checked}
    aria-disabled={props.disabled}
    data-slot="dropdown-menu-item"
    data-variant={props.variant ?? 'default'}
    class={cn(
      "group/dropdown-menu-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm select-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:focus:bg-destructive/10 aria-disabled:opacity-50 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
      props.class,
    )}
    onClick={props.disabled ? undefined : props.onSelect}
  >
    {props.children}
  </div>
}

export function DropdownMenuLabel(props) @{
  <div data-slot="dropdown-menu-label" class={cn('px-1.5 py-1 text-xs font-medium text-muted-foreground', props.class)}>
    {props.children}
  </div>
}

export function DropdownMenuSeparator() @{
  <div role="separator" data-slot="dropdown-menu-separator" class="-mx-1 my-1 h-px bg-border" />
}

export function DropdownMenuShortcut(props) @{
  <span data-slot="dropdown-menu-shortcut" class="ml-auto text-xs tracking-widest text-muted-foreground">
    {props.children}
  </span>
}
