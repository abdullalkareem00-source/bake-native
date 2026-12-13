import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Label (radix base), class string verbatim. It renders a <label> around its
// children: put the text and the field inside (a press on the label activates the field).
export function Label(props) @{
  <label
    data-slot="label"
    class={cn(
      'flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
      props.class,
    )}
  >
    {props.children}
  </label>
}
