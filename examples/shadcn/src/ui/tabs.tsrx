import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Tabs (radix base) on host elements instead of the Radix primitive: the screen
// owns the selected value (TabsTrigger `active` + onClick, TabsContent rendered for the selected
// tab). The elements carry the attributes the primitive sets (data-orientation /
// data-horizontal, role="tab", aria-selected, data-state), so the class strings are verbatim,
// except: the active trigger's `shadow-sm` is left out (Android draws no box-shadow yet:
// css-effects-host), and `data-active:` is written `data-[state=active]:` (the element carries
// data-state, as the Radix primitive does).
export function Tabs(props) @{
  <div data-slot="tabs" data-orientation="horizontal" data-horizontal="" class={cn('group/tabs flex gap-2 data-horizontal:flex-col', props.class)}>
    {props.children}
  </div>
}

export function TabsList(props) @{
  <div
    role="tablist"
    data-slot="tabs-list"
    data-variant="default"
    class={cn(
      'group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none bg-muted',
      props.class,
    )}
  >
    {props.children}
  </div>
}

export function TabsTrigger(props) @{
  <button
    type="button"
    role="tab"
    aria-selected={props.active}
    data-slot="tabs-trigger"
    data-state={props.active ? 'active' : 'inactive'}
    class={cn(
      "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
      'data-[state=active]:bg-background data-[state=active]:text-foreground dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 dark:data-[state=active]:text-foreground',
      props.class,
    )}
    onClick={props.onClick}
  >
    {props.children}
  </button>
}

export function TabsContent(props) @{
  <div role="tabpanel" data-slot="tabs-content" class={cn('flex-1 text-sm outline-none', props.class)}>
    {props.children}
  </div>
}
