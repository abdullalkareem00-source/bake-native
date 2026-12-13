// `react-resizable-panels` (4.x) on native targets: Group, Panel and Separator with flex-grow
// percentage layout, min/max/collapsible bounds, pointer-capture drag, keyboard stepping (5%,
// Home, End, Enter) and imperative refs. Non-percentage units (pixel numbers, px, em, rem, vh, vw),
// preview/snap modes, merged inline styles and browser-only Workspace/Grid/localStorage APIs fail
// closed.
import * as React from 'react';
import { jsx } from 'react/jsx-runtime';

const KEYBOARD_STEP = 5;
const ORIENTATIONS = new Set(['horizontal', 'vertical']);

function unsupported(name, reason, instead) {
  throw new Error(
    `react-resizable-panels ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`,
  );
}

/** Parses a v4 percentage size (`"50%"` or `"50"`). Numbers (px) and non-% units fail closed. */
function parsePercentage(name, value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value === 'number') {
    unsupported(
      `${name}={${value}}`,
      'numeric sizes are pixels in react-resizable-panels v4, and native panels size by percentage',
      `pass a percentage string such as ${name}="${value}%"`,
    );
  }
  if (typeof value !== 'string') {
    unsupported(name, 'size must be a percentage string', `pass a string such as ${name}="50%"`);
  }
  const trimmed = value.trim();
  const match = /^(\d+(?:\.\d+)?|\.\d+)%?$/.exec(trimmed);
  if (!match) {
    unsupported(
      `${name}="${value}"`,
      'only percentage sizes are supported on native targets',
      `pass a percentage string such as ${name}="50%"`,
    );
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    unsupported(`${name}="${value}"`, 'percentage must be between 0 and 100', 'pass a percentage from 0% to 100%');
  }
  return num;
}

function assignRef(ref, value) {
  if (typeof ref === 'function') ref(value);
  else if (ref && typeof ref === 'object') ref.current = value;
}

function composeRefs(...refs) {
  return (node) => {
    for (const ref of refs) assignRef(ref, node);
  };
}

const GroupContext = React.createContext(null);
const PanelContext = React.createContext(null);

export function Group({
  orientation = 'horizontal',
  defaultLayout,
  disabled = false,
  disableCursor: _disableCursor,
  id: idProp,
  onLayoutChange,
  onLayoutChanged,
  groupRef,
  elementRef,
  resizeTargetMinimumSize,
  resizePreviewMode,
  snapSizes,
  snapBehavior,
  style,
  children,
  ...props
}) {
  if (!ORIENTATIONS.has(orientation)) {
    unsupported(
      `Group orientation="${orientation}"`,
      'orientation must be "horizontal" or "vertical"',
      'pass orientation="horizontal" or orientation="vertical"',
    );
  }
  if (resizeTargetMinimumSize !== undefined)
    unsupported('Group resizeTargetMinimumSize', 'hit-area expansion is not implemented on native targets', 'size the Separator with CSS');
  if (resizePreviewMode !== undefined)
    unsupported('Group resizePreviewMode', 'separator preview overlays are not implemented on native targets', 'omit resizePreviewMode');
  if (snapSizes !== undefined)
    unsupported('Group snapSizes', 'snap sizes are not implemented on native targets', 'omit snapSizes');
  if (snapBehavior !== undefined)
    unsupported('Group snapBehavior', 'snap behavior is not implemented on native targets', 'omit snapBehavior');
  if (style !== undefined)
    unsupported('Group style', 'dynamic inline styles cannot be merged with flex layout on native targets', 'style Group with className');

  const autoId = React.useId();
  const groupId = idProp !== undefined ? String(idProp) : autoId;
  const groupEl = React.useRef(null);
  const panelsRef = React.useRef([]);
  const [sizes, setSizes] = React.useState(() => ({}));
  const [resizing, setResizing] = React.useState(false);

  const initialFor = React.useCallback(
    (index) => {
      const meta = panelsRef.current[index];
      if (!meta) return 0;
      if (defaultLayout && Object.hasOwn(defaultLayout, meta.id)) return defaultLayout[meta.id];
      if (meta.defaultSize !== undefined) return meta.defaultSize;
      const specified = panelsRef.current.reduce((sum, p) => sum + (p.defaultSize ?? 0), 0);
      const unspecified = panelsRef.current.filter((p) => p.defaultSize === undefined).length || 1;
      return Math.max(0, 100 - specified) / unspecified;
    },
    [defaultLayout],
  );

  const buildLayout = React.useCallback(
    (map) => {
      const out = {};
      for (let i = 0; i < panelsRef.current.length; i++) {
        const meta = panelsRef.current[i];
        out[meta.id] = map[i] ?? initialFor(i);
      }
      return out;
    },
    [initialFor],
  );

  const sizesRef = React.useRef(sizes);
  sizesRef.current = sizes;

  const sizeOf = React.useCallback((index) => sizes[index] ?? initialFor(index), [sizes, initialFor]);

  const applyBounds = React.useCallback(
    (beforeIdx, afterIdx, currentBefore, currentAfter, delta) => {
      const beforeMeta = panelsRef.current[beforeIdx];
      const afterMeta = panelsRef.current[afterIdx];
      if (!beforeMeta || !afterMeta || beforeMeta.disabled || afterMeta.disabled) return null;
      const total = currentBefore + currentAfter;
      let nextBefore = currentBefore + delta;
      if (beforeMeta.collapsible && nextBefore < beforeMeta.minSize) {
        const midpoint = (beforeMeta.collapsedSize + beforeMeta.minSize) / 2;
        nextBefore = nextBefore <= midpoint ? beforeMeta.collapsedSize : beforeMeta.minSize;
      } else {
        nextBefore = Math.max(beforeMeta.minSize, nextBefore);
      }
      nextBefore = Math.min(beforeMeta.maxSize, nextBefore);
      let nextAfter = total - nextBefore;
      if (afterMeta.collapsible && nextAfter < afterMeta.minSize) {
        const midpoint = (afterMeta.collapsedSize + afterMeta.minSize) / 2;
        nextAfter = nextAfter <= midpoint ? afterMeta.collapsedSize : afterMeta.minSize;
      } else {
        nextAfter = Math.max(afterMeta.minSize, nextAfter);
      }
      nextAfter = Math.min(afterMeta.maxSize, nextAfter);
      nextBefore = total - nextAfter;
      if (nextBefore === currentBefore && nextAfter === currentAfter) return null;
      return [nextBefore, nextAfter];
    },
    [],
  );

  const resize = React.useCallback(
    (separatorIndex, delta, commit = false) => {
      if (disabled) return;
      setSizes((prev) => {
        const beforeIdx = separatorIndex - 1;
        const afterIdx = separatorIndex;
        const currentBefore = prev[beforeIdx] ?? initialFor(beforeIdx);
        const currentAfter = prev[afterIdx] ?? initialFor(afterIdx);
        const bounded = applyBounds(beforeIdx, afterIdx, currentBefore, currentAfter, delta);
        if (!bounded) return prev;
        const next = { ...prev, [beforeIdx]: bounded[0], [afterIdx]: bounded[1] };
        const layout = buildLayout(next);
        onLayoutChange?.(layout);
        if (commit) onLayoutChanged?.(layout, { isUserInteraction: true });
        return next;
      });
    },
    [disabled, initialFor, applyBounds, buildLayout, onLayoutChange, onLayoutChanged],
  );

  const resizePanelTo = React.useCallback(
    (panelIndex, targetSize, isUserInteraction = false) => {
      if (disabled) return;
      setSizes((prev) => {
        const neighborIdx = panelIndex + 1 < panelsRef.current.length ? panelIndex + 1 : panelIndex - 1;
        if (neighborIdx < 0) return prev;
        const beforeIdx = Math.min(panelIndex, neighborIdx);
        const afterIdx = Math.max(panelIndex, neighborIdx);
        const current = prev[panelIndex] ?? initialFor(panelIndex);
        const delta = panelIndex === beforeIdx ? targetSize - current : current - targetSize;
        const currentBefore = prev[beforeIdx] ?? initialFor(beforeIdx);
        const currentAfter = prev[afterIdx] ?? initialFor(afterIdx);
        const bounded = applyBounds(beforeIdx, afterIdx, currentBefore, currentAfter, delta);
        if (!bounded) return prev;
        const next = { ...prev, [beforeIdx]: bounded[0], [afterIdx]: bounded[1] };
        const layout = buildLayout(next);
        onLayoutChange?.(layout);
        onLayoutChanged?.(layout, { isUserInteraction });
        return next;
      });
    },
    [disabled, initialFor, applyBounds, buildLayout, onLayoutChange, onLayoutChanged],
  );

  const commitLayout = React.useCallback(() => {
    onLayoutChanged?.(buildLayout(sizesRef.current), { isUserInteraction: true });
  }, [buildLayout, onLayoutChanged]);

  const claimPanel = React.useCallback((meta) => {
    const index = panelsRef.current.length;
    panelsRef.current.push(meta);
    return index;
  }, []);

  const updatePanel = React.useCallback((index, meta) => {
    panelsRef.current[index] = meta;
  }, []);

  const claimSeparator = React.useCallback(() => panelsRef.current.length, []);

  React.useImperativeHandle(
    groupRef,
    () => ({
      getLayout: () => buildLayout(sizesRef.current),
      setLayout: (nextLayout) => {
        const next = { ...sizesRef.current };
        for (let i = 0; i < panelsRef.current.length; i++) {
          const id = panelsRef.current[i].id;
          if (Object.hasOwn(nextLayout, id)) next[i] = nextLayout[id];
        }
        setSizes(next);
        const result = buildLayout(next);
        onLayoutChange?.(result);
        onLayoutChanged?.(result, { isUserInteraction: false });
        return result;
      },
    }),
    [buildLayout, onLayoutChange, onLayoutChanged],
  );

  const ctx = React.useMemo(
    () => ({
      id: groupId,
      orientation,
      disabled,
      resizing,
      setResizing,
      sizeOf,
      resize,
      resizePanelTo,
      commitLayout,
      claimPanel,
      updatePanel,
      claimSeparator,
      panelAt: (i) => panelsRef.current[i],
      groupEl,
    }),
    [
      groupId,
      orientation,
      disabled,
      resizing,
      sizeOf,
      resize,
      resizePanelTo,
      commitLayout,
      claimPanel,
      updatePanel,
      claimSeparator,
    ],
  );

  return jsx(GroupContext.Provider, {
    value: ctx,
    children: jsx('div', {
      ref: composeRefs(groupEl, elementRef),
      id: groupId,
      'data-group': '',
      'data-resizing': resizing ? '' : undefined,
      'aria-orientation': orientation,
      style: {
        display: 'flex',
        flexDirection: orientation === 'vertical' ? 'column' : 'row',
        overflow: 'hidden',
      },
      ...props,
      children,
    }),
  });
}

export function Panel({
  id: idProp,
  defaultSize,
  minSize,
  maxSize,
  collapsible = false,
  collapsedSize,
  collapsedThreshold,
  disabled = false,
  groupResizeBehavior,
  snapSizes,
  onResize,
  panelRef,
  elementRef,
  className,
  style,
  children,
  ...props
}) {
  const group = React.useContext(GroupContext);
  if (!group) {
    throw new Error('react-resizable-panels Panel must be rendered inside a Group.');
  }
  if (groupResizeBehavior !== undefined && groupResizeBehavior !== 'preserve-relative-size') {
    unsupported(
      `Panel groupResizeBehavior="${groupResizeBehavior}"`,
      'only percentage-preserving resize is supported on native targets',
      'omit groupResizeBehavior',
    );
  }
  if (snapSizes !== undefined)
    unsupported('Panel snapSizes', 'snap sizes are not implemented on native targets', 'omit snapSizes');
  if (collapsedThreshold !== undefined)
    unsupported(
      'Panel collapsedThreshold',
      'custom collapse thresholds are not implemented on native targets',
      'omit collapsedThreshold (halfway between collapsedSize and minSize is used)',
    );
  if (style !== undefined)
    unsupported('Panel style', 'dynamic inline styles cannot be merged with flex layout on native targets', 'style Panel with className');

  const parsedDefault = parsePercentage('Panel defaultSize', defaultSize, undefined);
  const parsedMin = parsePercentage('Panel minSize', minSize, 0);
  const parsedMax = parsePercentage('Panel maxSize', maxSize, 100);
  const parsedCollapsed = parsePercentage('Panel collapsedSize', collapsedSize, 0);

  const autoId = React.useId();
  const panelId = idProp !== undefined ? String(idProp) : autoId;
  const meta = {
    id: panelId,
    defaultSize: parsedDefault,
    minSize: parsedMin,
    maxSize: parsedMax,
    collapsible,
    collapsedSize: parsedCollapsed,
    disabled,
  };
  const [index] = React.useState(() => group.claimPanel(meta));
  group.updatePanel(index, meta);

  const size = group.sizeOf(index);
  const prevSize = React.useRef(size);
  const panelEl = React.useRef(null);

  React.useEffect(() => {
    if (prevSize.current !== size) {
      const prev = prevSize.current;
      prevSize.current = size;
      const rect = panelEl.current?.getBoundingClientRect?.();
      const px = rect ? (group.orientation === 'horizontal' ? rect.width : rect.height) : 0;
      onResize?.({ asPercentage: size, inPixels: px }, panelId, { asPercentage: prev, inPixels: px });
    }
  }, [size, panelId, onResize, group.orientation]);

  React.useImperativeHandle(
    panelRef,
    () => ({
      collapse() {
        if (collapsible) group.resizePanelTo(index, parsedCollapsed, false);
      },
      expand() {
        group.resizePanelTo(index, parsedDefault ?? Math.max(parsedMin, 10), false);
      },
      getSize() {
        const current = group.sizeOf(index);
        const rect = panelEl.current?.getBoundingClientRect?.();
        const px = rect ? (group.orientation === 'horizontal' ? rect.width : rect.height) : 0;
        return { asPercentage: current, inPixels: px };
      },
      isCollapsed() {
        return collapsible && group.sizeOf(index) <= parsedCollapsed;
      },
      resize(nextSize) {
        const pct = parsePercentage('Panel.resize', nextSize, parsedDefault ?? 50);
        group.resizePanelTo(index, pct, false);
      },
    }),
    [collapsible, group, index, parsedCollapsed, parsedDefault, parsedMin],
  );

  const panelCtx = React.useMemo(() => ({ id: panelId, index, size }), [panelId, index, size]);

  return jsx(PanelContext.Provider, {
    value: panelCtx,
    children: jsx('div', {
      ref: composeRefs(panelEl, elementRef),
      id: panelId,
      'data-panel': '',
      'data-disabled': disabled ? '' : undefined,
      style: {
        minHeight: 0,
        maxHeight: '100%',
        minWidth: 0,
        maxWidth: '100%',
        display: 'flex',
        flexGrow: size,
        flexShrink: 1,
        flexBasis: 0,
        overflow: 'visible',
      },
      ...props,
      children: jsx('div', {
        className,
        style: { maxHeight: '100%', maxWidth: '100%', flexGrow: 1, overflow: 'hidden' },
        children,
      }),
    }),
  });
}

export function Separator({
  id: idProp,
  disabled = false,
  disableDoubleClick: _disableDoubleClick,
  elementRef,
  preview,
  style,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onKeyDown,
  ...props
}) {
  const group = React.useContext(GroupContext);
  if (!group) {
    throw new Error('react-resizable-panels Separator must be rendered inside a Group.');
  }
  if (preview !== undefined)
    unsupported('Separator preview', 'separator preview overlays are not implemented on native targets', 'omit preview');
  if (style !== undefined)
    unsupported('Separator style', 'dynamic inline styles cannot be merged with separator layout on native targets', 'style Separator with className');

  const autoId = React.useId();
  const separatorId = idProp !== undefined ? String(idProp) : autoId;
  const [index] = React.useState(() => group.claimSeparator());
  const [active, setActive] = React.useState(false);
  const last = React.useRef(null);

  const horizontal = group.orientation === 'horizontal';
  const isDisabled = disabled || group.disabled;
  const prevPanel = group.panelAt(index - 1);
  const prevSize = group.sizeOf(index - 1);

  const span = () => {
    const box = group.groupEl.current?.getBoundingClientRect?.();
    return (horizontal ? box?.width : box?.height) || 1;
  };

  return jsx('div', {
    ref: elementRef,
    id: separatorId,
    role: 'separator',
    tabIndex: isDisabled ? undefined : 0,
    'aria-orientation': horizontal ? 'vertical' : 'horizontal',
    'aria-controls': prevPanel?.id,
    'aria-disabled': isDisabled || undefined,
    'aria-valuenow': Math.round(prevSize),
    'aria-valuemin': Math.round(prevPanel?.collapsible ? prevPanel.collapsedSize : (prevPanel?.minSize ?? 0)),
    'aria-valuemax': Math.round(prevPanel?.maxSize ?? 100),
    'data-separator': active ? 'active' : 'inactive',
    onPointerDown: (event) => {
      onPointerDown?.(event);
      if (event.defaultPrevented || isDisabled) return;
      event.currentTarget?.setPointerCapture?.(event.pointerId);
      last.current = horizontal ? event.clientX : event.clientY;
      setActive(true);
      group.setResizing(true);
    },
    onPointerMove: (event) => {
      onPointerMove?.(event);
      if (last.current === null || isDisabled) return;
      const at = horizontal ? event.clientX : event.clientY;
      group.resize(index, ((at - last.current) / span()) * 100, false);
      last.current = at;
    },
    onPointerUp: (event) => {
      onPointerUp?.(event);
      if (last.current !== null) {
        last.current = null;
        setActive(false);
        group.setResizing(false);
        group.commitLayout();
      }
    },
    onPointerCancel: (event) => {
      onPointerCancel?.(event);
      if (last.current !== null) {
        last.current = null;
        setActive(false);
        group.setResizing(false);
      }
    },
    onKeyDown: (event) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || isDisabled) return;
      if ((horizontal && event.key === 'ArrowLeft') || (!horizontal && event.key === 'ArrowUp')) {
        event.preventDefault();
        group.resize(index, -KEYBOARD_STEP, true);
      } else if ((horizontal && event.key === 'ArrowRight') || (!horizontal && event.key === 'ArrowDown')) {
        event.preventDefault();
        group.resize(index, KEYBOARD_STEP, true);
      } else if (event.key === 'Home') {
        event.preventDefault();
        const target = prevPanel?.collapsible ? prevPanel.collapsedSize : (prevPanel?.minSize ?? 0);
        group.resizePanelTo(index - 1, target, true);
      } else if (event.key === 'End') {
        event.preventDefault();
        group.resizePanelTo(index - 1, prevPanel?.maxSize ?? 100, true);
      } else if (event.key === 'Enter' && prevPanel?.collapsible) {
        event.preventDefault();
        const collapsed = prevSize <= prevPanel.collapsedSize;
        group.resizePanelTo(
          index - 1,
          collapsed ? (prevPanel.defaultSize ?? Math.max(prevPanel.minSize, 10)) : prevPanel.collapsedSize,
          true,
        );
      }
    },
    ...props,
  });
}

export function useGroupRef() {
  return React.useRef(null);
}

export function usePanelRef() {
  return React.useRef(null);
}

export function useGroupCallbackRef() {
  return React.useState(null);
}

export function usePanelCallbackRef() {
  return React.useState(null);
}

export function useIsResizing() {
  return React.useContext(GroupContext)?.resizing ?? false;
}

export function useParentGroup() {
  return React.useContext(GroupContext);
}

export function useParentPanel() {
  return React.useContext(PanelContext);
}

export function useDefaultLayout(options) {
  if (!options?.storage) {
    unsupported(
      'useDefaultLayout',
      'default layout persistence reads browser localStorage, which is unavailable on native targets',
      'pass an explicit storage implementation or manage defaultLayout in app state',
    );
  }
  const key = `react-resizable-panels:${options.id}`;
  const defaultLayout = React.useMemo(() => {
    const raw = options.storage.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  }, [key, options.storage]);
  const onLayoutChanged = React.useCallback(
    (layout) => {
      options.storage.setItem(key, JSON.stringify(layout));
    },
    [key, options.storage],
  );
  return { defaultLayout, onLayoutChanged };
}

export function Grid() {
  unsupported('Grid', '2D resizable grids are not implemented on native targets', 'nest horizontal and vertical Group components');
}

export function Cell() {
  unsupported('Cell', '2D resizable grids are not implemented on native targets', 'use Panel inside Group');
}

export function Gridline() {
  unsupported('Gridline', '2D resizable grids are not implemented on native targets', 'use Separator inside Group');
}

export function Workspace() {
  unsupported('Workspace', 'floating/dockable workspaces are not implemented on native targets', 'use Group, Panel and Separator');
}

export function SeparatorOverlay() {
  unsupported('SeparatorOverlay', 'separator overlays are not implemented on native targets', 'omit SeparatorOverlay');
}

export function useDefaultGridLayout() {
  unsupported('useDefaultGridLayout', '2D resizable grids are not implemented on native targets', 'use Group, Panel and Separator');
}

export function usePopoutWindows() {
  unsupported('usePopoutWindows', 'popout browser windows do not exist on native targets', 'render inside the app tree');
}
