import { cn } from '@octanejs/shadcn/cn';

// @octanejs/shadcn Table (radix base) on grid rows: native targets have no table layout (<table>
// is a build error), so each row is a CSS grid with the screen's column template (`cols`), with
// the ARIA table roles (table, row, columnheader, cell) Radix's <table> has implicitly. Classes from table.tsrx except: hover tint and selection stay, and the
// border-0 on the last row is a `last:` variant on the row instead of `[&_tr:last-child]`.
export function Table(props) @{
  <div data-slot="table-container" class="relative w-full overflow-x-auto">
    <div role="table" aria-label={props['aria-label']} data-slot="table" class={cn('flex w-full flex-col text-sm', props.class)}>
      {props.children}
    </div>
  </div>
}

export function TableRow(props) @{
  <div
    role="row"
    data-slot="table-row"
    class={cn('grid items-center border-b transition-colors last:border-b-0 hover:bg-muted/50', props.header ? 'hover:bg-transparent' : '', props.cols)}
  >
    {props.children}
  </div>
}

export function TableHead(props) @{
  <div role="columnheader" data-slot="table-head" class={cn('flex h-10 items-center px-2 text-left font-medium whitespace-nowrap text-foreground', props.class)}>
    {props.children}
  </div>
}

export function TableCell(props) @{
  <div role="cell" data-slot="table-cell" class={cn('flex min-w-0 items-center p-2 whitespace-nowrap', props.class)}>
    {props.children}
  </div>
}
