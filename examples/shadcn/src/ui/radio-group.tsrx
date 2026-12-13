import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn RadioGroup (radix base) on host elements: <div role="radiogroup"> and
// <div role="radio" tabindex="0" aria-checked data-state> (a <div>: the indicator dot is an
// element child, which the Rust core does not draw inside a <button>). The screen owns the value.
// Item classes verbatim except: no box-shadow (`shadow-xs`; not on Android), `disabled:` is
// `aria-disabled:`, and the dot is centred by flex instead of a -50% translate.
export function RadioGroup(props) @{
  <div role="radiogroup" aria-label={props['aria-label']} data-slot="radio-group" class={cn('grid w-full gap-3', props.class)}>
    {props.children}
  </div>
}

export function RadioGroupItem(props) @{
  const state = props.checked ? 'checked' : 'unchecked';
  <div
    role="radio"
    tabindex="0"
    aria-checked={props.checked}
    aria-label={props['aria-label']}
    data-slot="radio-group-item"
    data-state={state}
    class={cn('flex aspect-square size-4 shrink-0 items-center justify-center rounded-full border border-input text-primary outline-none focus-visible:border-ring data-[state=checked]:border-primary dark:bg-input/30', props.class)}
    onClick={props.onSelect}
  >
    @if (props.checked) {
      <div data-slot="radio-group-indicator" class="size-2 rounded-full bg-primary" />
    }
  </div>
}
