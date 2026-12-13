import { cn } from '@octanejs/shadcn/cn';
import { buttonVariants } from './button.tsrx';

// A month calendar in the style of shadcn's Calendar (react-day-picker, which @octanejs/shadcn
// does not port). The screen owns the shown month and the selected day. Month and weekday names
// are written out: Android and Windows Hermes have no Intl (global-Intl). The days are an ARIA
// grid as react-day-picker's: a row of weekday column headers, then one row per week of
// gridcells, each day's cell holding its text-only <button> (cells before the 1st and after the
// last day are empty). The selected day's cell is aria-selected, its button the primary fill;
// today is the accent fill, as upstream. The month arrows are <div role="button">s (element
// children of a <button> are not drawn).
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthName = (m) => MONTHS[m];

export function Calendar(props) @{
  const y = props.month.year;
  const m = props.month.month;
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const weeks = Array.from({ length: Math.ceil((first + days) / 7) }, (_, w) =>
    ({ w, cells: Array.from({ length: 7 }, (_, k) => ({ k, d: w * 7 + k - first + 1 })) }));
  const shift = (n) => {
    const t = new Date(y, m + n, 1);
    props.onMonthChange({ year: t.getFullYear(), month: t.getMonth() });
  };
  <div data-slot="calendar" class={cn('flex flex-col gap-2 p-1', props.class)}>
    <div class="flex h-8 items-center justify-between">
      <div role="button" tabindex="0" aria-label="Previous month" class={buttonVariants({ variant: 'ghost', size: 'icon' })} onClick={() => shift(-1)}>
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6" /></svg>
      </div>
      <div aria-live="polite" class="text-sm font-medium">{MONTHS[m] + ' ' + y}</div>
      <div role="button" tabindex="0" aria-label="Next month" class={buttonVariants({ variant: 'ghost', size: 'icon' })} onClick={() => shift(1)}>
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6" /></svg>
      </div>
    </div>
    <div role="grid" aria-label={MONTHS[m] + ' ' + y} class="flex flex-col gap-y-1">
      <div role="row" class="grid grid-cols-7">
        @for (const [k, w] of WEEKDAYS.entries(); key w) {
          <div role="columnheader" aria-label={WEEKDAY_NAMES[k]} class="flex h-6 items-center justify-center text-[0.8rem] text-muted-foreground">{w}</div>
        }
      </div>
      @for (const week of weeks; key week.w) {
        <Week cells={week.cells} days={days} month={m} year={y} selected={props.selected} today={props.today} onSelect={props.onSelect} />
      }
    </div>
  </div>
}

// One week: a row of seven gridcells (a component per row and per cell keeps each `@for` row
// one template: strict AOT).
function Week(props) @{
  <div role="row" class="grid grid-cols-7">
    @for (const c of props.cells; key c.k) {
      <Day d={c.d} days={props.days} month={props.month} year={props.year} selected={props.selected} today={props.today} onSelect={props.onSelect} />
    }
  </div>
}

// One day's gridcell: empty before the 1st and after the last day, else the day's button.
function Day(props) @{
  const y = props.year;
  const m = props.month;
  const d = props.d;
  const inMonth = d >= 1 && d <= props.days;
  const same = (a) => a && a.year === y && a.month === m && a.day === d;
  <div role="gridcell" aria-selected={inMonth ? (same(props.selected) ? 'true' : 'false') : undefined} class="flex size-8 items-center justify-center">
    @if (inMonth) {
      <button
        type="button"
        aria-label={MONTHS[m] + ' ' + d + ', ' + y}
        data-selected={same(props.selected) ? 'true' : 'false'}
        data-today={same(props.today) ? 'true' : 'false'}
        class="flex size-8 items-center justify-center rounded-md border border-transparent text-sm font-normal hover:bg-muted data-[today=true]:bg-muted data-[selected=true]:bg-primary data-[selected=true]:text-primary-foreground"
        onClick={() => props.onSelect({ year: y, month: m, day: d })}
      >
        {String(d)}
      </button>
    }
  </div>
}
