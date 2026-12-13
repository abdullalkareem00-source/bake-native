import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Checkbox (radix base) on a <div role="checkbox" tabindex="0"> instead of the
// Radix primitive's <button> (the Rust core does not draw element children of a <button>: the
// check mark was missing on macOS), with `disabled:` written `aria-disabled:`; the indicator is Lucide's Check, inlined. Class strings verbatim except
// `data-checked:` written `data-[state=checked]:` (the element carries data-state).
export function Checkbox(props) @{
  <div
    role="checkbox"
    tabindex="0"
    aria-checked={props.checked}
    aria-label={props['aria-label']}
    aria-disabled={props.disabled}
    data-slot="checkbox"
    data-state={props.checked ? 'checked' : 'unchecked'}
    class={cn(
      'peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-colors outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:data-[state=checked]:bg-primary',
      props.class,
    )}
    onClick={() => props.onCheckedChange?.(!props.checked)}
  >
    @if (props.checked) {
      <span data-slot="checkbox-indicator" class="grid place-content-center text-current transition-none [&>svg]:size-3.5">
        <svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
    }
  </div>
}
