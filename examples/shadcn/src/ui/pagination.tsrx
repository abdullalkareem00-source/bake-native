import { cn } from '@octanejs/shadcn/cn';
import { buttonVariants } from './button.tsrx';

// @octanejs/shadcn Pagination (radix base). Upstream's links are <a href>; native targets have no
// navigation (href is an error), so the pages are buttons and the screen owns the page. The current
// page is aria-current="page" with the outline variant, as upstream. Previous / Next are text only,
// so they stay <button>s (the chevrons are left out: element children of a <button> are not drawn).
export function Pagination(props) @{
  <nav aria-label="pagination" data-slot="pagination" class={cn('mx-auto flex w-full justify-center', props.class)}>
    <div data-slot="pagination-content" class="flex items-center gap-0.5">
      <button type="button" aria-label="Go to previous page" disabled={props.page <= 1} class={buttonVariants({ variant: 'ghost', size: 'default' })} onClick={() => props.onPageChange(props.page - 1)}>
        Previous
      </button>
      @for (const n of Array.from({ length: props.pages }, (_, i) => i + 1); key n) {
        <button
          type="button"
          aria-current={n === props.page ? 'page' : undefined}
          data-slot="pagination-link"
          data-active={n === props.page ? 'true' : 'false'}
          class={buttonVariants({ variant: n === props.page ? 'outline' : 'ghost', size: 'icon' })}
          onClick={() => props.onPageChange(n)}
        >
          {String(n)}
        </button>
      }
      <button type="button" aria-label="Go to next page" disabled={props.page >= props.pages} class={buttonVariants({ variant: 'ghost', size: 'default' })} onClick={() => props.onPageChange(props.page + 1)}>
        Next
      </button>
    </div>
  </nav>
}
