import { cn } from '@octanejs/shadcn/cn';
import { POPUP, anchored, usePopover } from './anchor.tsrx';

// @octanejs/shadcn Tooltip (radix base) without the Radix primitive: the screen shows it while
// the pointer is over the trigger (<Anchor onHover>). It is a `popover="manual"` (no light
// dismiss: the pointer leaving hides it) next to the trigger, in the top layer and anchored
// below it (above near the bottom of the screen), as a role="tooltip". Touch screens have no hover, so on a
// phone it never shows (as on the web). Upstream's class string except: below instead of above,
// no arrow, no tw-animate-css.
export function Tooltip(props) @{
  const [ref] = usePopover(props.open);
  <div
    popover="manual"
    ref={ref}
    role="tooltip"
    data-slot="tooltip-content"
    class={cn('bake-fade max-w-xs items-center [&:popover-open]:inline-flex gap-1.5 rounded-md border-0 bg-foreground px-3 py-1.5 text-xs text-background', POPUP)}
    style={anchored(props.anchor, props.align ?? 'start', 6)}
  >
    {props.children}
  </div>
}
