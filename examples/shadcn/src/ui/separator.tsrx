import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Separator (radix base) on a <div>; class string verbatim.
export function Separator(props) @{
  <div
    role="separator"
    data-slot="separator"
    data-orientation={props.orientation ?? 'horizontal'}
    class={cn(
      'shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
      props.class,
    )}
  />
}
