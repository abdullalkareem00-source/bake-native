import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Card (radix base). Adapted: the card outline is `border` instead of `ring-1`
// (ring is a box-shadow, which Android does not draw yet: css-effects-host); Card takes `footer`
// (pb-0, which upstream applies with has-data-[slot=card-footer]:) and CardHeader takes
// `action` instead of detecting a CardAction child with :has() (native never matches :has), and
// drops `@container/card-header` (container queries are web-only).
export function Card(props) @{
  <div
    data-slot="card"
    data-size={props.size ?? 'default'}
    class={cn('group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-xl bg-card py-(--card-spacing) text-sm text-card-foreground border border-foreground/10 [--card-spacing:--spacing(4)] data-[size=sm]:[--card-spacing:--spacing(3)]', props.footer ? 'pb-0' : '', props.class)}
  >
    {props.children}
  </div>
}

export function CardHeader(props) @{
  <div
    data-slot="card-header"
    class={cn('group/card-header grid auto-rows-min items-start gap-1 rounded-t-xl px-(--card-spacing) [.border-b]:pb-(--card-spacing)', props.action ? 'grid-cols-[1fr_auto]' : '', props.class)}
  >
    {props.children}
  </div>
}

export function CardTitle(props) @{
  <div data-slot="card-title" class={cn('cn-font-heading text-base leading-snug font-medium group-data-[size=sm]/card:text-sm', props.class)}>
    {props.children}
  </div>
}

export function CardDescription(props) @{
  <div data-slot="card-description" class={cn('text-sm text-muted-foreground', props.class)}>
    {props.children}
  </div>
}

export function CardAction(props) @{
  <div data-slot="card-action" class={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', props.class)}>
    {props.children}
  </div>
}

export function CardContent(props) @{
  <div data-slot="card-content" class={cn('px-(--card-spacing)', props.class)}>
    {props.children}
  </div>
}

export function CardFooter(props) @{
  <div data-slot="card-footer" class={cn('flex items-center rounded-b-xl border-t bg-muted/50 p-(--card-spacing)', props.class)}>
    {props.children}
  </div>
}
