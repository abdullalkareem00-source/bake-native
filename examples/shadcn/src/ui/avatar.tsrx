import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Avatar + AvatarFallback (radix base) on host elements. Adapted: no ::after
// outline (its `mix-blend-mode` is not drawn on native targets); AvatarImage is left out (its
// image would be a remote <img>, and this example has no network).
export function Avatar(props) @{
  <span
    data-slot="avatar"
    data-size={props.size ?? 'default'}
    class={cn('group/avatar relative flex size-8 shrink-0 rounded-full select-none data-[size=lg]:size-10 data-[size=sm]:size-6', props.class)}
  >
    {props.children}
  </span>
}

export function AvatarFallback(props) @{
  <span
    data-slot="avatar-fallback"
    class={cn('flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs', props.class)}
  >
    {props.children}
  </span>
}
