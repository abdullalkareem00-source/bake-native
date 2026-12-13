import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn NativeSelect (radix base): a <select> in the platform's own look (the
// browser's control on the web, the system control on iOS and macOS: @bake-native/octane/controls.css).
// Upstream draws it as a plain box (appearance: none) with its own chevron; on iOS that drew the
// options' labels under the selected one, so the platform control is kept and upstream's box
// classes are left out (only the height and the text size remain).
export function NativeSelect(props) @{
  <select
    data-slot="native-select"
    aria-label={props['aria-label']}
    value={props.value}
    class={cn('h-8 min-w-0 text-sm', props.class)}
    onChange={(e) => props.onValueChange?.(e.target.value)}
  >
    {props.children}
  </select>
}
