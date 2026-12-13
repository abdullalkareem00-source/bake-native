import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Breadcrumb (radix base). Links are buttons (no href on native targets); the
// last item is the current page (aria-current="page"). Classes verbatim except
// `wrap-break-word` (overflow-wrap other than normal is not drawn on Android).
export function Breadcrumb(props) @{
  <nav aria-label="breadcrumb" data-slot="breadcrumb" class={props.class}>
    <div role="list" data-slot="breadcrumb-list" class="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      @for (const item of props.items.map((label, i) => ({ label, i, last: i === props.items.length - 1 })); key item.i) {
        <BreadcrumbItem item={item} onNavigate={props.onNavigate} />
      }
    </div>
  </nav>
}


// One item: the separator before it (hidden on the first), then the link, or the current page
// (the last item: aria-current="page", not pressable).
function BreadcrumbItem(props) @{
  const item = props.item;
  <div role="listitem" data-slot="breadcrumb-item" class="inline-flex items-center gap-1.5">
    <svg aria-hidden="true" data-slot="breadcrumb-separator" class={item.i === 0 ? 'hidden' : 'size-3.5'} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="m9 18 6-6-6-6" />
    </svg>
    <button
      type="button"
      aria-current={item.last ? 'page' : undefined}
      disabled={item.last}
      data-slot={item.last ? 'breadcrumb-page' : 'breadcrumb-link'}
      class={item.last ? 'border border-transparent font-normal text-foreground' : 'border border-transparent transition-colors hover:text-foreground'}
      onClick={() => props.onNavigate?.(item.i)}
    >
      {item.label}
    </button>
  </div>
}