// `cmdk` (1.x) on native targets: Command, Input, List, Empty, Group, Item, Separator, Loading,
// Dialog, defaultFilter and useCommandState. Preserves cmdk's filtering, group/separator hiding,
// keyboard navigation (ArrowUp/Down, Home, End, Enter, vim Ctrl+N/J/P/K), pointer selection,
// ARIA combobox/listbox/option semantics and `cmdk-*` attributes without DOM queries, synthetic
// Events or ResizeObserver. Unsupported options (`asChild`, Dialog `container`) fail closed.
import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { jsx, jsxs } from 'react/jsx-runtime';

function unsupported(name, reason, instead) {
  throw new Error(`cmdk ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`);
}

function rejectAsChild(component, asChild) {
  if (asChild) {
    unsupported(
      `${component} asChild`,
      'polymorphic asChild slot merging is not implemented for cmdk on native targets',
      `render ${component} directly and style it with className`,
    );
  }
}

/** Extracts visible text from React children for default item value inference. */
function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (React.isValidElement(node)) {
    return node.props?.value ?? textOf(node.props?.children);
  }
  return '';
}

/** Default command-score-style filter returning 0 (no match) .. 1 (exact match). */
export function defaultFilter(value, search, keywords) {
  const query = String(search ?? '').trim().toLowerCase();
  if (!query) return 1;
  const target = [value, ...(keywords ?? [])].join(' ').trim().toLowerCase();
  if (!target) return 0;
  if (target === query) return 1;
  if (target.startsWith(query)) return 0.9;
  const idx = target.indexOf(query);
  if (idx >= 0) {
    const boundary = idx === 0 || /\s/.test(target[idx - 1]);
    return boundary ? 0.75 : 0.5;
  }
  // Subsequence fallback (matching cmdk's fuzzy matching).
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) qi++;
  }
  return qi === query.length ? 0.25 : 0;
}

const SR_ONLY_LABEL_STYLE = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: '0',
  margin: '-1px',
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  borderWidth: '0',
};

const CommandContext = React.createContext(null);

function useCommand() {
  const ctx = React.useContext(CommandContext);
  if (!ctx) throw new Error('cmdk subcomponents must be rendered inside <Command>.');
  return ctx;
}

function visibleEnabled(entries) {
  return [...entries.values()]
    .filter((entry) => entry.matches && !entry.disabled)
    .sort((a, b) => a.order - b.order);
}

export const CommandRoot = React.forwardRef(function CommandRoot(
  {
    value: valueProp,
    defaultValue,
    onValueChange,
    shouldFilter = true,
    filter = defaultFilter,
    loop = false,
    disablePointerSelection = false,
    vimBindings = true,
    label,
    asChild,
    onKeyDown,
    children,
    ...props
  },
  forwardedRef,
) {
  rejectAsChild('Command', asChild);
  const [search, setSearch] = React.useState('');
  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue ?? '');
  const controlled = valueProp !== undefined;
  const selected = controlled ? valueProp : uncontrolledValue;
  const [snapshot, setSnapshot] = React.useState(() => ({
    ready: false,
    count: 0,
    items: new Map(),
    groups: new Set(),
    selectedItemId: undefined,
  }));

  const entries = React.useRef(new Map());
  const counter = React.useRef(0);
  const listId = React.useId();
  const inputId = React.useId();
  const labelId = React.useId();

  const setSelected = React.useCallback(
    (next) => {
      if (!controlled) setUncontrolledValue(next);
      onValueChange?.(next);
    },
    [controlled, onValueChange],
  );

  const selectedRef = React.useRef(selected);
  selectedRef.current = selected;

  const refresh = React.useCallback(() => {
    const items = new Map();
    const groups = new Set();
    let count = 0;
    for (const entry of entries.current.values()) {
      items.set(entry.value, entry.score);
      if (entry.matches) {
        count++;
        if (entry.groupId) groups.add(entry.groupId);
      }
    }
    const enabled = visibleEnabled(entries.current);
    const current = selectedRef.current;
    const valid = enabled.find((e) => e.value === current);
    const nextSelected = valid ? current : (enabled[0]?.value ?? '');
    if (nextSelected !== current) {
      if (!controlled) setUncontrolledValue(nextSelected);
      onValueChange?.(nextSelected);
    }
    const activeEntry = enabled.find((e) => e.value === nextSelected);
    setSnapshot({ ready: true, count, items, groups, selectedItemId: activeEntry?.itemId });
  }, [controlled, onValueChange]);

  React.useLayoutEffect(() => {
    refresh();
  }, [refresh]);

  const move = (step) => {
    const enabled = visibleEnabled(entries.current);
    if (enabled.length === 0) return;
    const at = enabled.findIndex((e) => e.value === selectedRef.current);
    let targetIndex;
    if (at < 0) {
      targetIndex = step > 0 ? 0 : enabled.length - 1;
    } else if (loop) {
      targetIndex = (at + step + enabled.length) % enabled.length;
    } else {
      targetIndex = Math.max(0, Math.min(enabled.length - 1, at + step));
    }
    const next = enabled[targetIndex];
    if (next) {
      setSelected(next.value);
      setSnapshot((prev) => ({ ...prev, selectedItemId: next.itemId }));
    }
  };

  const jump = (toEnd) => {
    const enabled = visibleEnabled(entries.current);
    if (enabled.length === 0) return;
    const next = toEnd ? enabled[enabled.length - 1] : enabled[0];
    setSelected(next.value);
    setSnapshot((prev) => ({ ...prev, selectedItemId: next.itemId }));
  };

  const state = React.useMemo(
    () => ({
      ready: snapshot.ready,
      search,
      value: selected,
      selectedItemId: snapshot.selectedItemId,
      filtered: {
        count: snapshot.count,
        items: snapshot.items,
        groups: snapshot.groups,
      },
    }),
    [search, selected, snapshot],
  );

  const ctx = React.useMemo(
    () => ({
      search,
      setSearch,
      selected,
      setSelected,
      shouldFilter,
      filter,
      disablePointerSelection,
      entries,
      refresh,
      nextOrder: () => counter.current++,
      listId,
      inputId,
      labelId,
      state,
    }),
    [search, selected, setSelected, shouldFilter, filter, disablePointerSelection, refresh, listId, inputId, labelId, state],
  );

  return jsx(CommandContext.Provider, {
    value: ctx,
    children: jsxs('div', {
      ref: forwardedRef,
      'cmdk-root': '',
      'aria-label': label,
      onKeyDown: (event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        const key = event.key;
        const ctrl = Boolean(event.ctrlKey);
        if (key === 'ArrowDown' || (vimBindings && ctrl && (key === 'n' || key === 'j'))) {
          event.preventDefault();
          move(1);
        } else if (key === 'ArrowUp' || (vimBindings && ctrl && (key === 'p' || key === 'k'))) {
          event.preventDefault();
          move(-1);
        } else if (key === 'Home') {
          event.preventDefault();
          jump(false);
        } else if (key === 'End') {
          event.preventDefault();
          jump(true);
        } else if (key === 'Enter' && selectedRef.current) {
          const entry = entries.current.get(selectedRef.current);
          if (entry && entry.matches && !entry.disabled) {
            event.preventDefault();
            entry.select?.(entry.value);
          }
        }
      },
      ...props,
      children: [
        jsx('label', {
          'cmdk-label': '',
          htmlFor: inputId,
          id: labelId,
          style: SR_ONLY_LABEL_STYLE,
          children: label,
        }),
        children,
      ],
    }),
  });
});

export const CommandInput = React.forwardRef(function CommandInput(
  { value, onValueChange, onChange, asChild, ...props },
  forwardedRef,
) {
  rejectAsChild('Command.Input', asChild);
  const command = useCommand();
  const isControlled = value !== undefined;
  return jsx('input', {
    ref: forwardedRef,
    'cmdk-input': '',
    type: 'text',
    id: command.inputId,
    role: 'combobox',
    'aria-expanded': 'true',
    'aria-controls': command.listId,
    'aria-activedescendant': command.state.selectedItemId,
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    value: isControlled ? value : command.search,
    onChange: (event) => {
      onChange?.(event);
      const next = String(event.target?.value ?? '');
      if (!isControlled) command.setSearch(next);
      onValueChange?.(next);
    },
    ...props,
  });
});

export const CommandList = React.forwardRef(function CommandList(
  { label = 'Suggestions', asChild, children, ...props },
  forwardedRef,
) {
  rejectAsChild('Command.List', asChild);
  const command = useCommand();
  return jsx('div', {
    ref: forwardedRef,
    'cmdk-list': '',
    role: 'listbox',
    id: command.listId,
    'aria-label': label,
    ...props,
    children: jsx('div', { 'cmdk-list-sizer': '', children }),
  });
});

export const CommandEmpty = React.forwardRef(function CommandEmpty({ asChild, ...props }, forwardedRef) {
  rejectAsChild('Command.Empty', asChild);
  const command = useCommand();
  // Avoid mounting `<div cmdk-empty>` on the initial render before items register in
  // `useLayoutEffect` (which otherwise shifts baked adoption slots and creates extra views).
  const isEmpty = command.state.ready && command.state.filtered.count === 0;
  return isEmpty ? jsx('div', { ref: forwardedRef, 'cmdk-empty': '', role: 'presentation', ...props }) : null;
});

const GroupContext = React.createContext(null);

export const CommandGroup = React.forwardRef(function CommandGroup(
  { heading, children, value: valueProp, forceMount = false, asChild, ...props },
  forwardedRef,
) {
  rejectAsChild('Command.Group', asChild);
  const command = useCommand();
  const groupId = React.useId();
  const headingId = React.useId();
  const value = valueProp ?? (typeof heading === 'string' ? heading : groupId);

  const hasMatch = React.useMemo(() => {
    if (forceMount || !command.shouldFilter || !command.search.trim()) return true;
    return command.state.filtered.groups.has(groupId);
  }, [forceMount, command.shouldFilter, command.search, command.state.filtered.groups, groupId]);

  const groupCtx = React.useMemo(() => ({ id: groupId, forceMount }), [groupId, forceMount]);

  return jsx(GroupContext.Provider, {
    value: groupCtx,
    children: jsxs('div', {
      ref: forwardedRef,
      'cmdk-group': '',
      role: 'presentation',
      hidden: !hasMatch,
      'data-value': value,
      ...props,
      children: [
        heading
          ? jsx('div', { 'cmdk-group-heading': '', 'aria-hidden': 'true', id: headingId, children: heading })
          : null,
        jsx('div', {
          'cmdk-group-items': '',
          role: 'group',
          'aria-labelledby': heading ? headingId : undefined,
          children,
        }),
      ],
    }),
  });
});

export const CommandSeparator = React.forwardRef(function CommandSeparator(
  { alwaysRender = false, asChild, ...props },
  forwardedRef,
) {
  rejectAsChild('Command.Separator', asChild);
  const command = useCommand();
  if (!alwaysRender && command.search.trim()) return null;
  return jsx('div', { ref: forwardedRef, 'cmdk-separator': '', role: 'separator', ...props });
});

export const CommandItem = React.forwardRef(function CommandItem(
  {
    value: valueProp,
    disabled = false,
    onSelect,
    keywords,
    forceMount = false,
    asChild,
    children,
    onClick,
    onPointerMove,
    ...props
  },
  forwardedRef,
) {
  rejectAsChild('Command.Item', asChild);
  const command = useCommand();
  const group = React.useContext(GroupContext);
  const itemId = React.useId();
  const value = (valueProp ?? textOf(children)).trim();
  const isForced = forceMount || Boolean(group?.forceMount);

  const score =
    !command.shouldFilter || !command.search.trim()
      ? 1
      : command.filter(value, command.search, keywords);
  const matches = isForced || score > 0;

  const [order] = React.useState(() => command.nextOrder());
  const { entries, refresh } = command;

  React.useLayoutEffect(() => {
    entries.current.set(value, {
      order,
      value,
      score,
      matches,
      disabled,
      select: onSelect,
      groupId: group?.id,
      itemId,
    });
    refresh();
  }, [entries, refresh, order, value, score, matches, disabled, onSelect, group?.id, itemId]);

  React.useLayoutEffect(
    () => () => {
      entries.current.delete(value);
      refresh();
    },
    [entries, refresh, value],
  );

  if (!matches) return null;

  const isSelected = command.selected === value;

  return jsx('div', {
    ref: forwardedRef,
    'cmdk-item': '',
    id: itemId,
    role: 'option',
    'aria-selected': isSelected,
    'aria-disabled': disabled || undefined,
    'data-selected': isSelected ? 'true' : 'false',
    'data-disabled': disabled ? 'true' : 'false',
    'data-value': value,
    onPointerMove: (event) => {
      onPointerMove?.(event);
      if (!disabled && !isSelected && !command.disablePointerSelection) {
        command.setSelected(value);
      }
    },
    onClick: (event) => {
      onClick?.(event);
      if (!event.defaultPrevented && !disabled) {
        command.setSelected(value);
        onSelect?.(value);
      }
    },
    ...props,
    children,
  });
});

export const CommandLoading = React.forwardRef(function CommandLoading(
  { progress, label = 'Loading...', asChild, children, ...props },
  forwardedRef,
) {
  rejectAsChild('Command.Loading', asChild);
  return jsx('div', {
    ref: forwardedRef,
    'cmdk-loading': '',
    role: 'progressbar',
    'aria-valuenow': progress,
    'aria-valuemin': 0,
    'aria-valuemax': 100,
    'aria-label': label,
    ...props,
    children: jsx('div', { 'aria-hidden': 'true', children }),
  });
});

export const CommandDialog = React.forwardRef(function CommandDialog(
  {
    open,
    onOpenChange,
    overlayClassName,
    contentClassName,
    container,
    label,
    children,
    ...commandProps
  },
  forwardedRef,
) {
  if (container != null) {
    unsupported('Command.Dialog container', 'native portals always render at the root of the tree', 'omit container');
  }
  return jsx(DialogPrimitive.Root, {
    open,
    onOpenChange,
    children: jsx(DialogPrimitive.Portal, {
      children: jsxs(React.Fragment, {
        children: [
          jsx(DialogPrimitive.Overlay, { 'cmdk-overlay': '', className: overlayClassName }),
          jsx(DialogPrimitive.Content, {
            'aria-label': label,
            'cmdk-dialog': '',
            className: contentClassName,
            children: jsx(CommandRoot, { ref: forwardedRef, ...commandProps, children }),
          }),
        ],
      }),
    }),
  });
});

export function useCommandState(selector) {
  const command = useCommand();
  return selector(command.state);
}

export const Command = Object.assign(CommandRoot, {
  List: CommandList,
  Item: CommandItem,
  Input: CommandInput,
  Group: CommandGroup,
  Separator: CommandSeparator,
  Dialog: CommandDialog,
  Empty: CommandEmpty,
  Loading: CommandLoading,
});
