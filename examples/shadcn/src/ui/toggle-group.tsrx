import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn ToggleGroup / Toggle (radix base, variant="outline", spacing 0) on host
// elements: <div role="group"> and <button aria-pressed data-state="on|off"> (text only, so a
// <button> is fine). The screen owns the pressed values (one for type="single", several for
// type="multiple"). Classes from toggle.tsrx and toggle-group.tsrx except: no box-shadow, no
// fit-content width (web-only), and the outline variant's hover is muted.
export function ToggleGroup(props) @{
  <div role="group" aria-label={props['aria-label']} data-slot="toggle-group" data-variant="outline" class={cn('group/toggle-group flex items-center rounded-md', props.class)}>
    {props.children}
  </div>
}

export function ToggleGroupItem(props) @{
  <button
    type="button"
    aria-pressed={props.pressed}
    data-slot="toggle-group-item"
    data-state={props.pressed ? 'on' : 'off'}
    class={cn(
      'inline-flex h-8 min-w-0 flex-1 shrink-0 items-center justify-center gap-2 rounded-none border border-l-0 border-input bg-transparent px-2.5 text-sm font-medium whitespace-nowrap outline-none first:rounded-l-md first:border-l last:rounded-r-md hover:bg-muted focus-visible:border-ring data-[state=on]:bg-accent data-[state=on]:text-accent-foreground',
      props.class,
    )}
    onClick={props.onClick}
  >
    {props.children}
  </button>
}
