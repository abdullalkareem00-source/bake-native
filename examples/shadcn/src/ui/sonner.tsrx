import { useEffect, useRef } from 'octane';
import { cn } from '@octanejs/shadcn/cn';
import { SHOWN_FLEX } from './anchor.tsrx';

// Toasts in the style of shadcn's Sonner. @octanejs/shadcn's sonner.tsrx wraps the sonner library
// (portals, measured stacking, swipe), so this is an app-owned toaster: the screen keeps the list
// (add one, remove it after a timeout) and renders <Toaster>, a `popover="manual"` region at the
// bottom (bottom right from 40rem) in the top layer, shown again whenever a toast arrives so it
// is above a dialog opened since. The region is a polite live region so screen readers announce
// each toast. Toasts slide in with `bake-slide-up` (tailwind.css). No box-shadow (not drawn on
// Android) but a border.
export function Toaster(props) @{
  const ref = useRef(null);
  const count = props.toasts.length;
  const last = count ? props.toasts[count - 1].id : 0;
  useEffect(() => {
    const el = ref.current;
    if (!el?.togglePopover) return;
    el.togglePopover(false);
    if (count) el.togglePopover(true);
  }, [last, count]);
  <div
    popover="manual"
    ref={ref}
    role="status"
    aria-live="polite"
    data-slot="toaster"
    class={cn('top-auto right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 m-0 flex-col gap-2 overflow-visible border-0 bg-transparent p-0 sm:right-6 sm:left-auto sm:w-80', SHOWN_FLEX)}
  >
    @for (const t of props.toasts; key t.id) {
      <Toast toast={t} onDismiss={props.onDismiss} />
    }
  </div>
}


function Toast(props) @{
  const t = props.toast;
  const bad = t.tone === 'destructive';
  <div data-slot="toast" class="bake-slide-up flex items-center gap-3 rounded-lg border border-foreground/10 bg-popover px-4 py-3 text-sm text-popover-foreground">
    <svg class={cn('size-4 shrink-0', bad ? 'text-destructive' : 'text-foreground')} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d={bad ? 'M12 8v4M12 16h.01' : 'm9 12 2 2 4-4'} />
    </svg>
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <div class="font-medium">{t.title}</div>
      <div class={t.description ? 'text-xs text-muted-foreground' : 'hidden'}>{t.description ?? ''}</div>
    </div>
    <button
      type="button"
      class={t.action ? 'h-7 shrink-0 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground' : 'hidden'}
      onClick={() => { t.action?.onClick(); props.onDismiss(t.id); }}
    >
      {t.action?.label ?? ''}
    </button>
  </div>
}