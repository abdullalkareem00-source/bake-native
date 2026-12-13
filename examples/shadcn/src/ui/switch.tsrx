import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Switch (radix base) on a <div role="switch" tabindex="0"> instead of the Radix
// primitive's <button>: the Rust core does not draw element children of a <button> (the thumb
// was missing on macOS).
// Class strings verbatim except: `disabled:` is `aria-disabled:` (a <div> has no :disabled), and
// no `shadow-xs` on the track, `ring-0` (an empty box-shadow) or `pointer-events-none` on the
// thumb (Android draws no box-shadow and has no pointer-events: none yet; taps on the thumb reach
// the switch either way).
export function Switch(props) @{
  const state = props.checked ? 'checked' : 'unchecked';
  <div
    role="switch"
    tabindex="0"
    aria-checked={props.checked}
    aria-label={props['aria-label']}
    aria-disabled={props.disabled}
    data-slot="switch"
    data-state={state}
    data-size={props.size ?? 'default'}
    class={cn(
      'peer group/switch inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 data-[size=default]:h-[1.15rem] data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80',
      props.class,
    )}
    onClick={() => props.onCheckedChange?.(!props.checked)}
  >
    <span
      data-slot="switch-thumb"
      data-state={state}
      class="block rounded-full bg-background transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground"
    />
  </div>
}
