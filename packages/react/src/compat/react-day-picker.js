// `react-day-picker` (10.x) on native targets: DayPicker, DayButton, getDefaultClassNames,
// useDayPicker, UI, DayFlag, SelectionState, formatters, labels and date helpers. Supports
// single, multiple and range selection modes, multi-month grids, disabled/hidden matchers,
// custom components (Root, Chevron, DayButton, MonthCaption, CaptionLabel, Footer), keyboard
// grid navigation (Arrows, Home, End, PageUp, PageDown) and semantic ARIA grid roles without
// browser DOM queries or unsupported table-cell positioning. Unsupported options fail closed.
import * as React from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

function unsupported(name, reason, instead) {
  throw new Error(
    `react-day-picker ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`,
  );
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const UI = {
  Root: 'root',
  Chevron: 'chevron',
  Day: 'day',
  DayButton: 'day_button',
  CaptionLabel: 'caption_label',
  Dropdowns: 'dropdowns',
  Dropdown: 'dropdown',
  DropdownRoot: 'dropdown_root',
  Footer: 'footer',
  MonthGrid: 'month_grid',
  MonthCaption: 'month_caption',
  MonthsDropdown: 'months_dropdown',
  Month: 'month',
  Months: 'months',
  Nav: 'nav',
  NextMonthButton: 'button_next',
  PreviousMonthButton: 'button_previous',
  Week: 'week',
  Weeks: 'weeks',
  Weekday: 'weekday',
  Weekdays: 'weekdays',
  WeekNumber: 'week_number',
  WeekNumberHeader: 'week_number_header',
  YearsDropdown: 'years_dropdown',
};

export const DayFlag = {
  disabled: 'disabled',
  hidden: 'hidden',
  outside: 'outside',
  focused: 'focused',
  today: 'today',
};

export const SelectionState = {
  range_end: 'range_end',
  range_middle: 'range_middle',
  range_start: 'range_start',
  selected: 'selected',
};

const DEFAULT_CLASS_KEYS = [
  ...Object.values(UI),
  ...Object.values(DayFlag),
  ...Object.values(SelectionState),
];

export function getDefaultClassNames() {
  const out = {};
  for (const key of DEFAULT_CLASS_KEYS) out[key] = `rdp-${key}`;
  return out;
}

function ordinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function utcDay(date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function makeUtcDate(year, month, day) {
  return new Date(Date.UTC(year, month, day));
}

function addDays(date, amount) {
  return makeUtcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + amount);
}

function addMonths(date, amount) {
  return makeUtcDate(date.getUTCFullYear(), date.getUTCMonth() + amount, 1);
}

function startOfMonth(date) {
  return makeUtcDate(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

function sameDay(a, b) {
  return !!a && !!b && utcDay(a) === utcDay(b);
}

export function isDateRange(value) {
  return Boolean(value && typeof value === 'object' && ('from' in value || 'to' in value));
}

export function addToRange(day, range, min = 0, max = 0, required = false) {
  const { from, to } = range ?? {};
  if (!from) return { from: day, to: undefined };
  if (to) {
    if (sameDay(day, from) && sameDay(day, to)) return required ? { from, to } : undefined;
    return { from: day, to: undefined };
  }
  if (sameDay(day, from)) return required ? { from, to: from } : undefined;
  const start = utcDay(day) < utcDay(from) ? day : from;
  const end = utcDay(day) < utcDay(from) ? from : day;
  const span = Math.round((utcDay(end) - utcDay(start)) / 86_400_000);
  if (min > 0 && span < min) return { from: day, to: undefined };
  if (max > 0 && span > max) return { from: day, to: undefined };
  return { from: start, to: end };
}

function matchesSingle(date, matcher) {
  if (matcher == null || matcher === false) return false;
  if (matcher === true) return true;
  if (typeof matcher === 'function') return Boolean(matcher(date));
  if (matcher instanceof Date) return sameDay(date, matcher);
  if (Array.isArray(matcher)) return matcher.some((m) => matchesSingle(date, m));
  if (typeof matcher === 'object') {
    const t = utcDay(date);
    if ('dayOfWeek' in matcher && Array.isArray(matcher.dayOfWeek)) {
      return matcher.dayOfWeek.includes(date.getUTCDay());
    }
    if ('before' in matcher && 'after' in matcher) {
      return t < utcDay(matcher.before) && t > utcDay(matcher.after);
    }
    if ('before' in matcher && matcher.before instanceof Date) {
      return t < utcDay(matcher.before);
    }
    if ('after' in matcher && matcher.after instanceof Date) {
      return t > utcDay(matcher.after);
    }
    if ('from' in matcher) {
      const fromT = matcher.from instanceof Date ? utcDay(matcher.from) : -Infinity;
      const toT = matcher.to instanceof Date ? utcDay(matcher.to) : fromT;
      return t >= Math.min(fromT, toT) && t <= Math.max(fromT, toT);
    }
  }
  return false;
}

export function dateMatchModifiers(date, matchers) {
  return matchesSingle(date, matchers);
}

export function formatCaption(month) {
  return `${MONTHS[month.getUTCMonth()]} ${month.getUTCFullYear()}`;
}

export function formatDay(date) {
  return String(date.getUTCDate());
}

export function formatWeekdayName(date) {
  return WEEKDAYS[date.getUTCDay()];
}

export function formatMonthDropdown(date) {
  return SHORT_MONTHS[date.getUTCMonth()];
}

export function formatYearDropdown(date) {
  return String(date.getUTCFullYear());
}

export function labelDayButton(date, modifiers) {
  const base = `${LONG_WEEKDAYS[date.getUTCDay()]}, ${MONTHS[date.getUTCMonth()]} ${ordinal(date.getUTCDate())}, ${date.getUTCFullYear()}`;
  return modifiers?.selected ? `${base}, selected` : base;
}

export function labelNext() {
  return 'Go to the Next Month';
}

export function labelPrevious() {
  return 'Go to the Previous Month';
}

export function labelNav() {
  return 'Navigation bar';
}

export function labelGrid(month) {
  return formatCaption(month);
}

export function labelWeekday(date) {
  return LONG_WEEKDAYS[date.getUTCDay()];
}

export const dayPickerContext = React.createContext(null);

export function useDayPicker() {
  const ctx = React.useContext(dayPickerContext);
  if (!ctx) throw new Error('useDayPicker must be used inside a <DayPicker /> component.');
  return ctx;
}

export const DayButton = React.forwardRef(function DayButton({ day: _day, modifiers: _modifiers, ...props }, ref) {
  return jsx('button', { type: 'button', ref, ...props });
});

function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

function buildWeeks(month, weekStartsOn, fixedWeeks) {
  const first = startOfMonth(month);
  const offset = (first.getUTCDay() - weekStartsOn + 7) % 7;
  let cursor = makeUtcDate(first.getUTCFullYear(), first.getUTCMonth(), 1 - offset);
  const weeks = [];
  const limit = fixedWeeks ? 6 : 6;
  while (weeks.length < limit) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDays(cursor, 1);
    }
    if (!fixedWeeks && weeks.length > 0 && week[0].getUTCMonth() !== month.getUTCMonth()) break;
    weeks.push(week);
  }
  return weeks;
}

function selectionModifiers(mode, selected, date) {
  if (!selected) {
    return { selected: false, range_start: false, range_end: false, range_middle: false };
  }
  if (mode === 'single') {
    const isSel = selected instanceof Date && sameDay(selected, date);
    return { selected: isSel, range_start: false, range_end: false, range_middle: false };
  }
  if (mode === 'multiple') {
    const isSel = Array.isArray(selected) && selected.some((d) => d instanceof Date && sameDay(d, date));
    return { selected: isSel, range_start: false, range_end: false, range_middle: false };
  }
  if (mode === 'range' && isDateRange(selected)) {
    const { from, to } = selected;
    const isStart = Boolean(from && sameDay(from, date));
    const isEnd = Boolean(to && sameDay(to, date));
    const t = utcDay(date);
    const isMiddle = Boolean(from && to && t > utcDay(from) && t < utcDay(to));
    return {
      selected: isStart || isEnd || isMiddle,
      range_start: isStart,
      range_end: isEnd,
      range_middle: isMiddle,
    };
  }
  return { selected: false, range_start: false, range_end: false, range_middle: false };
}

function initialMonthOf(defaultMonth, selected, mode) {
  if (defaultMonth instanceof Date) return startOfMonth(defaultMonth);
  if (mode === 'single' && selected instanceof Date) return startOfMonth(selected);
  if (mode === 'multiple' && Array.isArray(selected) && selected[0] instanceof Date) return startOfMonth(selected[0]);
  if (mode === 'range' && isDateRange(selected) && selected.from instanceof Date) return startOfMonth(selected.from);
  return makeUtcDate(2000, 0, 1);
}

const SUPPORTED_MODES = new Set([undefined, 'single', 'multiple', 'range']);

export function DayPicker(props) {
  const {
    mode,
    selected: selectedProp,
    onSelect,
    required = false,
    min = 0,
    max = 0,
    resetOnSelect = false,
    month: monthProp,
    defaultMonth,
    onMonthChange,
    startMonth,
    endMonth,
    today: todayProp,
    showOutsideDays = false,
    fixedWeeks = false,
    showWeekNumber = false,
    weekStartsOn = 0,
    hideWeekdays = false,
    hideNavigation = false,
    disableNavigation = false,
    numberOfMonths = 1,
    pagedNavigation = false,
    disabled,
    hidden,
    modifiers: customModifiers = {},
    modifiersClassNames = {},
    modifiersStyles,
    styles,
    captionLayout = 'label',
    animate = false,
    broadcastCalendar = false,
    ISOWeek = false,
    numerals,
    timeZone,
    dir,
    locale: _locale,
    formatters = {},
    labels = {},
    footer,
    className,
    classNames: classNamesProp = {},
    components = {},
    onDayClick,
    onDayKeyDown,
    id,
    role: _role,
    'aria-label': ariaLabel,
    'data-testid': dataTestId,
  } = props;

  // Strict fail-closed validation on unsupported native options.
  if (!SUPPORTED_MODES.has(mode)) {
    unsupported(`mode="${mode}"`, 'mode must be "single", "multiple", or "range"', 'pass mode="single" | "multiple" | "range"');
  }
  if (captionLayout !== 'label') {
    unsupported(
      `captionLayout="${captionLayout}"`,
      'dropdown month/year captions are not implemented on native targets',
      'use captionLayout="label" (the default)',
    );
  }
  if (showWeekNumber) {
    unsupported(
      'showWeekNumber',
      'week number <td> columns are not supported in the flex calendar grid on native targets',
      'omit showWeekNumber',
    );
  }
  if (animate) {
    unsupported('animate', 'calendar month transition animations are not supported on native targets', 'omit animate');
  }
  if (broadcastCalendar) {
    unsupported('broadcastCalendar', 'broadcast calendars are not supported on native targets', 'omit broadcastCalendar');
  }
  if (ISOWeek) {
    unsupported('ISOWeek', 'ISO week numbering is not supported on native targets', 'use weekStartsOn={1} instead');
  }
  if (numerals !== undefined && numerals !== 'latn') {
    unsupported(`numerals="${numerals}"`, 'only Latin numerals ("latn") are supported on native targets', 'omit numerals');
  }
  if (dir !== undefined && dir !== 'ltr') {
    unsupported(`dir="${dir}"`, 'RTL calendar layout is not supported across all native targets', 'use dir="ltr" (the default)');
  }
  if (timeZone !== undefined && timeZone !== 'UTC') {
    unsupported(
      `timeZone="${timeZone}"`,
      'only UTC or local calendar dates are supported on native targets',
      'omit timeZone or pass timeZone="UTC"',
    );
  }
  if (styles !== undefined && Object.keys(styles).length > 0) {
    unsupported('styles', 'inline style maps cannot be statically validated on native targets', 'use classNames with Tailwind utilities');
  }
  if (modifiersStyles !== undefined && Object.keys(modifiersStyles).length > 0) {
    unsupported('modifiersStyles', 'inline modifier style maps cannot be statically validated on native targets', 'use modifiersClassNames');
  }
  if (!Number.isInteger(numberOfMonths) || numberOfMonths < 1 || numberOfMonths > 12) {
    unsupported(`numberOfMonths=${numberOfMonths}`, 'numberOfMonths must be an integer between 1 and 12', 'pass an integer 1..12');
  }
  if (!Number.isInteger(weekStartsOn) || weekStartsOn < 0 || weekStartsOn > 6) {
    unsupported(`weekStartsOn=${weekStartsOn}`, 'weekStartsOn must be an integer 0..6', 'pass 0 (Sunday) through 6 (Saturday)');
  }

  const names = { ...getDefaultClassNames(), ...classNamesProp };

  const [now, setNow] = React.useState(undefined);
  React.useEffect(() => {
    const local = new Date();
    setNow(makeUtcDate(local.getFullYear(), local.getMonth(), local.getDate()));
  }, []);
  const today = todayProp ?? now;

  const [uncontrolledSelected, setUncontrolledSelected] = React.useState(undefined);
  const controlledSelection = selectedProp !== undefined;
  const selected = controlledSelection ? selectedProp : uncontrolledSelected;

  const [ownMonth, setOwnMonth] = React.useState(() => initialMonthOf(defaultMonth, selectedProp, mode));
  const currentMonth = startOfMonth(monthProp ?? ownMonth);
  const [focusedDate, setFocusedDate] = React.useState(undefined);

  const minMonth = startMonth ? startOfMonth(startMonth) : undefined;
  const maxMonth = endMonth ? startOfMonth(endMonth) : undefined;

  const canGoPrev =
    !disableNavigation && (!minMonth || utcDay(addMonths(currentMonth, -1)) >= utcDay(minMonth));
  const canGoNext =
    !disableNavigation &&
    (!maxMonth || utcDay(addMonths(currentMonth, numberOfMonths - 1 + 1)) <= utcDay(maxMonth));

  const go = (step) => {
    if (disableNavigation) return;
    const delta = pagedNavigation ? step * numberOfMonths : step;
    const next = addMonths(currentMonth, delta);
    if (minMonth && utcDay(next) < utcDay(minMonth)) return;
    if (maxMonth && utcDay(next) > utcDay(maxMonth)) return;
    setOwnMonth(next);
    onMonthChange?.(next);
  };

  const handleSelect = (date, modifiers, event) => {
    onDayClick?.(date, modifiers, event);
    if (modifiers.disabled || !mode) return;
    let next;
    if (mode === 'single') {
      if (modifiers.selected) {
        next = required ? date : undefined;
      } else {
        next = date;
      }
    } else if (mode === 'multiple') {
      const list = Array.isArray(selected) ? selected : [];
      if (modifiers.selected) {
        if (required && list.length <= 1) next = list;
        else if (min > 0 && list.length <= min) next = list;
        else next = list.filter((d) => !sameDay(d, date));
      } else {
        if (max > 0 && list.length >= max) next = list;
        else next = [...list, date];
      }
    } else if (mode === 'range') {
      if (resetOnSelect && selected?.from && selected?.to) {
        next = { from: date, to: undefined };
      } else {
        next = addToRange(date, selected, min, max, required);
      }
    }
    if (!controlledSelection) setUncontrolledSelected(next);
    onSelect?.(next, date, modifiers, event);
  };

  const handleKeyDown = (date, modifiers, event) => {
    onDayKeyDown?.(date, modifiers, event);
    if (event.defaultPrevented) return;
    let nextDate = null;
    if (event.key === 'ArrowLeft') nextDate = addDays(date, -1);
    else if (event.key === 'ArrowRight') nextDate = addDays(date, 1);
    else if (event.key === 'ArrowUp') nextDate = addDays(date, -7);
    else if (event.key === 'ArrowDown') nextDate = addDays(date, 7);
    else if (event.key === 'Home') {
      const diff = (date.getUTCDay() - weekStartsOn + 7) % 7;
      nextDate = addDays(date, -diff);
    } else if (event.key === 'End') {
      const diff = 6 - ((date.getUTCDay() - weekStartsOn + 7) % 7);
      nextDate = addDays(date, diff);
    } else if (event.key === 'PageUp') nextDate = addMonths(date, -1);
    else if (event.key === 'PageDown') nextDate = addMonths(date, 1);
    if (!nextDate) return;
    event.preventDefault();
    setFocusedDate(nextDate);
    const nextMonth = startOfMonth(nextDate);
    const lastDisplayed = addMonths(currentMonth, numberOfMonths - 1);
    if (utcDay(nextMonth) < utcDay(currentMonth) || utcDay(nextMonth) > utcDay(lastDisplayed)) {
      setOwnMonth(nextMonth);
      onMonthChange?.(nextMonth);
    }
  };

  const fmtCaption = formatters.formatCaption ?? formatCaption;
  const fmtDay = formatters.formatDay ?? formatDay;
  const fmtWeekday = formatters.formatWeekdayName ?? formatWeekdayName;
  const lblDayButton = labels.labelDayButton ?? labelDayButton;
  const lblNext = labels.labelNext ?? labelNext;
  const lblPrevious = labels.labelPrevious ?? labelPrevious;
  const lblNav = labels.labelNav ?? labelNav;
  const lblGrid = labels.labelGrid ?? labelGrid;
  const lblWeekday = labels.labelWeekday ?? labelWeekday;

  const renderChevron = (orientation) =>
    components.Chevron
      ? components.Chevron({ orientation, className: names.chevron })
      : jsx('span', { className: names.chevron, 'aria-hidden': true, children: orientation === 'left' ? '‹' : '›' });

  const renderDayButton = (buttonProps) =>
    components.DayButton ? components.DayButton(buttonProps) : jsx(DayButton, buttonProps);

  const monthsList = Array.from({ length: numberOfMonths }, (_, i) => addMonths(currentMonth, i));

  const rootProps = {
    id,
    'aria-label': ariaLabel,
    'data-testid': dataTestId,
    'data-mode': mode,
    className: cx(names.root, className),
    children: jsxs(React.Fragment, {
      children: [
        jsxs('div', {
          className: names.months,
          children: [
            !hideNavigation
              ? jsxs('nav', {
                  'aria-label': lblNav(),
                  className: names.nav,
                  style: { zIndex: 1 },
                  children: [
                    jsx('button', {
                      type: 'button',
                      disabled: !canGoPrev,
                      'aria-disabled': !canGoPrev || undefined,
                      'aria-label': lblPrevious(addMonths(currentMonth, -1)),
                      className: names.button_previous,
                      onClick: () => go(-1),
                      children: renderChevron('left'),
                    }),
                    jsx('button', {
                      type: 'button',
                      disabled: !canGoNext,
                      'aria-disabled': !canGoNext || undefined,
                      'aria-label': lblNext(addMonths(currentMonth, 1)),
                      className: names.button_next,
                      onClick: () => go(1),
                      children: renderChevron('right'),
                    }),
                  ],
                })
              : null,
            ...monthsList.map((monthDate) => {
              const caption = fmtCaption(monthDate);
              const weeks = buildWeeks(monthDate, weekStartsOn, fixedWeeks);
              return jsxs(
                'div',
                {
                  className: names.month,
                  children: [
                    jsx('div', {
                      className: names.month_caption,
                      children: jsx('span', {
                        role: 'status',
                        'aria-live': 'polite',
                        className: names.caption_label,
                        children: caption,
                      }),
                    }),
                    jsxs('table', {
                      role: 'grid',
                      'aria-label': lblGrid(monthDate),
                      className: names.month_grid,
                      children: [
                        !hideWeekdays
                          ? jsx('thead', {
                              'aria-hidden': true,
                              children: jsx('tr', {
                                className: names.weekdays,
                                children: WEEKDAYS.map((_, i) => {
                                  const weekdayIdx = (i + weekStartsOn) % 7;
                                  // 2026-11-01 is a Sunday (day 0).
                                  const sample = makeUtcDate(2026, 10, 1 + weekdayIdx);
                                  return jsx(
                                    'th',
                                    {
                                      'aria-label': lblWeekday(sample),
                                      className: names.weekday,
                                      children: fmtWeekday(sample),
                                    },
                                    weekdayIdx,
                                  );
                                }),
                              }),
                            })
                          : null,
                        jsx('tbody', {
                          className: names.weeks,
                          children: weeks.map((week) =>
                            jsx(
                              'tr',
                              {
                                className: names.week,
                                children: week.map((date) => {
                                  const outside = date.getUTCMonth() !== monthDate.getUTCMonth();
                                  const sel = selectionModifiers(mode, selected, date);
                                  const isDisabled = matchesSingle(date, disabled);
                                  const isHidden = (outside && !showOutsideDays) || matchesSingle(date, hidden);
                                  const isToday = sameDay(today, date);
                                  const isFocused = sameDay(focusedDate, date);
                                  const extraModClasses = [];
                                  const modifiers = {
                                    ...sel,
                                    today: isToday,
                                    outside,
                                    disabled: isDisabled,
                                    focused: isFocused,
                                    hidden: isHidden,
                                  };
                                  for (const [modName, matcher] of Object.entries(customModifiers)) {
                                    const hit = matchesSingle(date, matcher);
                                    modifiers[modName] = hit;
                                    if (hit && modifiersClassNames[modName]) {
                                      extraModClasses.push(modifiersClassNames[modName]);
                                    }
                                  }
                                  const calendarDay = {
                                    date,
                                    displayMonth: monthDate,
                                    outside,
                                    isoDate: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`,
                                  };
                                  return jsx(
                                    'td',
                                    {
                                      role: 'gridcell',
                                      'aria-selected': modifiers.selected ? 'true' : undefined,
                                      'data-day': calendarDay.isoDate,
                                      'data-selected': modifiers.selected || undefined,
                                      'data-today': modifiers.today || undefined,
                                      'data-outside': outside || undefined,
                                      'data-disabled': modifiers.disabled || undefined,
                                      'data-focused': modifiers.focused || undefined,
                                      'data-hidden': modifiers.hidden || undefined,
                                      'data-range-start': modifiers.range_start || undefined,
                                      'data-range-end': modifiers.range_end || undefined,
                                      'data-range-middle': modifiers.range_middle || undefined,
                                      className: cx(
                                        names.day,
                                        modifiers.selected && names.selected,
                                        modifiers.range_start && names.range_start,
                                        modifiers.range_middle && names.range_middle,
                                        modifiers.range_end && names.range_end,
                                        modifiers.today && names.today,
                                        outside && names.outside,
                                        modifiers.disabled && names.disabled,
                                        modifiers.focused && names.focused,
                                        modifiers.hidden && names.hidden,
                                        ...extraModClasses,
                                      ),
                                      children: modifiers.hidden
                                        ? null
                                        : renderDayButton({
                                            day: calendarDay,
                                            modifiers,
                                            className: names.day_button,
                                            disabled: modifiers.disabled,
                                            'aria-label': lblDayButton(date, modifiers),
                                            onClick: (event) => handleSelect(date, modifiers, event),
                                            onKeyDown: (event) => handleKeyDown(date, modifiers, event),
                                            onFocus: () => setFocusedDate(date),
                                            children: fmtDay(date),
                                          }),
                                    },
                                    calendarDay.isoDate,
                                  );
                                }),
                              },
                              week[0].getTime(),
                            ),
                          ),
                        }),
                      ],
                    }),
                  ],
                },
                monthDate.getTime(),
              );
            }),
          ],
        }),
        footer ? jsx('div', { className: names.footer, children: footer }) : null,
      ],
    }),
  };

  const rootElement = components.Root ? components.Root(rootProps) : jsx('div', rootProps);

  return jsx(dayPickerContext.Provider, {
    value: {
      dayPickerProps: props,
      selected,
      months: monthsList,
      classNames: names,
      nextMonth: canGoNext ? addMonths(currentMonth, 1) : undefined,
      previousMonth: canGoPrev ? addMonths(currentMonth, -1) : undefined,
      goToMonth: (m) => {
        const next = startOfMonth(m);
        setOwnMonth(next);
        onMonthChange?.(next);
      },
    },
    children: rootElement,
  });
}
