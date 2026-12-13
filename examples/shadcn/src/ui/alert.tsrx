import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Alert (radix base). Adapted: no `text-balance` (text-wrap: balance is web-only: the lines would break differently); the icon column is set by the `icon` prop
// (`grid-cols-[auto_1fr] gap-x-2`, the classes upstream applies with has-[>svg]:, which native
// never matches) and the title / description sit in column 2 explicitly.
export function Alert(props) @{
  <div
    data-slot="alert"
    role="alert"
    class={cn(
      "group/alert relative grid w-full gap-0.5 rounded-lg border px-2.5 py-2 text-left text-sm *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
      props.icon ? 'grid-cols-[auto_1fr] gap-x-2' : '',
      props.variant === 'destructive' ? 'bg-card text-destructive *:data-[slot=alert-description]:text-destructive/90 *:[svg]:text-current' : 'bg-card text-card-foreground',
      props.class,
    )}
  >
    {props.children}
  </div>
}

export function AlertTitle(props) @{
  <div data-slot="alert-title" class={cn('font-medium', props.icon ? 'col-start-2' : '', props.class)}>
    {props.children}
  </div>
}

export function AlertDescription(props) @{
  <div data-slot="alert-description" class={cn('text-sm text-muted-foreground', props.icon ? 'col-start-2' : '', props.class)}>
    {props.children}
  </div>
}
