import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Collapsible (radix base) on host elements. Upstream adds no classes (the app
// styles the trigger); this one is a full-width row with a chevron, a <div role="button"
// aria-expanded> for the same reason as the accordion trigger.
export function Collapsible(props) @{
  <div data-slot="collapsible" data-state={props.open ? 'open' : 'closed'} class={cn('flex flex-col', props.class)}>
    <div
      role="button"
      tabindex="0"
      aria-expanded={props.open}
      data-slot="collapsible-trigger"
      class="flex items-center justify-between gap-4 rounded-md py-1 text-sm font-medium"
      onClick={props.onToggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') props.onToggle(); }}
    >
      <span>{props.title}</span>
      <svg class={cn('size-4 text-muted-foreground transition-transform', props.open ? 'rotate-180' : '')} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="m6 9 6 6 6-6" />
      </svg>
    </div>
    @if (props.open) {
      <div data-slot="collapsible-content" class="bake-drop flex flex-col gap-3 pt-2">
        {props.children}
      </div>
    }
  </div>
}
