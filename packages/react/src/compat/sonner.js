// `sonner` (2.x) on native targets: Toaster, toast (default, success, info, warning, error,
// loading, message, custom, promise, dismiss, getHistory, getToasts) and useSonner over a manual
// popover in the top layer. When no toast is active (including on the baked first screen), the
// container stays `display: none` with zero visible boxes and zero layout shift. Unsupported
// browser-only options fail closed.
import * as React from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

function unsupported(name, reason, instead) {
  throw new Error(
    `sonner ${name} is not supported on native targets: ${reason}. Instead: ${instead}.`,
  );
}

const POSITIONS = new Set([
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]);

const THEMES = new Set(['light', 'dark', 'system']);

let toasts = [];
let history = [];
let nextId = 1;
const timers = new Map();
const listeners = new Set();

function emit() {
  for (const listener of [...listeners]) listener();
}

function clearTimer(id) {
  const handle = timers.get(id);
  if (handle !== undefined) {
    clearTimeout(handle);
    timers.delete(id);
  }
}

function dismiss(id) {
  if (id === undefined) {
    const prev = toasts;
    for (const t of prev) {
      clearTimer(t.id);
      t.onDismiss?.(t);
    }
    toasts = [];
    emit();
    return;
  }
  const existing = toasts.find((t) => t.id === id);
  if (!existing) return id;
  clearTimer(id);
  toasts = toasts.filter((t) => t.id !== id);
  history.push({ id, dismiss: true });
  existing.onDismiss?.(existing);
  emit();
  return id;
}

function scheduleAutoClose(item) {
  clearTimer(item.id);
  if (item.type === 'loading' || item.duration === Infinity || item.duration <= 0) return;
  const handle = setTimeout(() => {
    timers.delete(item.id);
    const live = toasts.find((t) => t.id === item.id);
    if (!live) return;
    toasts = toasts.filter((t) => t.id !== item.id);
    live.onAutoClose?.(live);
    emit();
  }, item.duration);
  timers.set(item.id, handle);
}

function validateToastInlineStyle(label, style) {
  if (!style || typeof style !== 'object') return;
  for (const key of Object.keys(style)) {
    if (!key.startsWith('--')) {
      unsupported(
        `${label}.${key}`,
        'dynamic inline styles on toasts cannot be statically checked on native targets',
        'style toasts via toastOptions.classNames or className',
      );
    }
  }
}

function add(type, title, options = {}) {
  if (options.style) validateToastInlineStyle('toast style', options.style);
  if (options.actionButtonStyle)
    unsupported('actionButtonStyle', 'inline button styles are not supported on native targets', 'use toastOptions.classNames.actionButton');
  if (options.cancelButtonStyle)
    unsupported('cancelButtonStyle', 'inline button styles are not supported on native targets', 'use toastOptions.classNames.cancelButton');

  const id = options.id ?? nextId++;
  const duration = options.duration ?? 4000;
  const item = {
    ...options,
    id,
    type,
    title,
    duration,
    dismissible: options.dismissible ?? true,
  };
  const idx = toasts.findIndex((t) => t.id === id);
  if (idx >= 0) {
    toasts = toasts.map((t, i) => (i === idx ? item : t));
  } else {
    toasts = [...toasts, item];
  }
  history.push(item);
  emit();
  scheduleAutoClose(item);
  return id;
}

function custom(jsxFn, options = {}) {
  const id = options.id ?? nextId++;
  return add('default', undefined, { ...options, id, jsx: jsxFn(id) });
}

function toastPromise(promiseOrFn, data = {}) {
  let id;
  if (data.loading !== undefined) {
    id = add('loading', data.loading, { ...data, duration: Infinity });
  }
  const p = typeof promiseOrFn === 'function' ? promiseOrFn() : promiseOrFn;
  const resolveResult = (handler, value) => (typeof handler === 'function' ? handler(value) : handler);

  const wrapped = Promise.resolve(p)
    .then(async (res) => {
      if (data.success !== undefined) {
        const out = await resolveResult(data.success, res);
        if (out && typeof out === 'object' && 'message' in out) {
          add('success', out.message, { ...data, ...out, id });
        } else {
          add('success', out, { ...data, id });
        }
      } else if (id !== undefined) {
        dismiss(id);
      }
      return res;
    })
    .catch(async (err) => {
      if (data.error !== undefined) {
        const out = await resolveResult(data.error, err);
        if (out && typeof out === 'object' && 'message' in out) {
          add('error', out.message, { ...data, ...out, id });
        } else {
          add('error', out, { ...data, id });
        }
      } else if (id !== undefined) {
        dismiss(id);
      }
      throw err;
    })
    .finally(() => {
      data.finally?.();
    });

  wrapped.catch(() => {});
  return { unwrap: () => wrapped };
}

export const toast = Object.assign((title, options) => add('default', title, options), {
  success: (title, options) => add('success', title, options),
  info: (title, options) => add('info', title, options),
  warning: (title, options) => add('warning', title, options),
  error: (title, options) => add('error', title, options),
  loading: (title, options) => add('loading', title, options),
  message: (title, options) => add('default', title, options),
  custom,
  promise: toastPromise,
  dismiss,
  getHistory: () => [...history],
  getToasts: () => [...toasts],
});

export function useSonner() {
  const [list, setList] = React.useState(toasts);
  React.useEffect(() => {
    const update = () => setList(toasts);
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return { toasts: list };
}

function renderNode(value) {
  return typeof value === 'function' ? value() : value;
}

function isActionObject(action) {
  return Boolean(action && typeof action === 'object' && !React.isValidElement(action) && 'label' in action && 'onClick' in action);
}

function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

const TOAST_CARD_STYLE = {
  display: 'flex',
  width: '100%',
  alignItems: 'center',
  gap: 6,
  borderRadius: 8,
  borderWidth: 1,
  borderStyle: 'solid',
  padding: 16,
  fontSize: 13,
};
const ICON_STYLE = { display: 'flex', width: 16, height: 16, flexShrink: 0 };
const CONTENT_STYLE = { display: 'flex', flexGrow: 1, flexDirection: 'column', gap: 2 };
const TITLE_STYLE = { fontWeight: 500 };
const ACTION_STYLE = { borderRadius: 4, paddingLeft: 8, paddingRight: 8, paddingTop: 4, paddingBottom: 4, fontSize: 12, fontWeight: 500 };
const CLOSE_STYLE = { borderRadius: 4, padding: 4, fontSize: 12 };

export const Toaster = React.forwardRef(function Toaster(
  {
    id,
    theme = 'light',
    position = 'bottom-right',
    hotkey,
    richColors = false,
    invert = false,
    expand: _expand = false,
    duration: _duration,
    gap: _gap,
    visibleToasts = 3,
    closeButton = false,
    toastOptions,
    className,
    style,
    offset,
    mobileOffset,
    dir = 'ltr',
    swipeDirections,
    icons,
    customAriaLabel,
    containerAriaLabel = 'Notifications',
  },
  forwardedRef,
) {
  if (!THEMES.has(theme)) {
    unsupported(`theme="${theme}"`, 'theme must be "light", "dark", or "system"', 'pass theme="light" | "dark" | "system"');
  }
  if (!POSITIONS.has(position)) {
    unsupported(
      `position="${position}"`,
      'position must be one of top-left, top-center, top-right, bottom-left, bottom-center, bottom-right',
      'pass a valid Sonner position',
    );
  }
  if (dir !== 'ltr' && dir !== 'auto') {
    unsupported(`dir="${dir}"`, 'RTL toast direction is not supported across all native targets', 'use dir="ltr" or omit dir');
  }
  if (!Number.isInteger(visibleToasts) || visibleToasts < 1) {
    unsupported(`visibleToasts=${visibleToasts}`, 'visibleToasts must be a positive integer', 'pass a positive integer');
  }
  if (hotkey !== undefined && (!Array.isArray(hotkey) || hotkey.length > 0)) {
    unsupported('hotkey', 'global window keyboard hotkeys are not implemented on native targets', 'omit hotkey');
  }
  if (swipeDirections !== undefined) {
    unsupported('swipeDirections', 'swipe-to-dismiss gestures are not implemented on native targets', 'omit swipeDirections');
  }
  if (offset !== undefined) {
    unsupported('offset', 'custom viewport offset values require dynamic inline CSS variables not applied on native targets', 'omit offset or style with className');
  }
  if (mobileOffset !== undefined) {
    unsupported('mobileOffset', 'custom mobileOffset values are not supported on native targets', 'omit mobileOffset');
  }
  if (style !== undefined) validateToastInlineStyle('Toaster style', style);
  if (toastOptions?.style) validateToastInlineStyle('toastOptions.style', toastOptions.style);
  if (toastOptions?.actionButtonStyle) {
    unsupported('toastOptions.actionButtonStyle', 'inline button styles are not supported on native targets', 'use toastOptions.classNames.actionButton');
  }
  if (toastOptions?.cancelButtonStyle) {
    unsupported('toastOptions.cancelButtonStyle', 'inline button styles are not supported on native targets', 'use toastOptions.classNames.cancelButton');
  }

  const [list, setList] = React.useState(() =>
    toasts.filter((t) => (id ? t.toasterId === id : !t.toasterId)),
  );

  React.useEffect(() => {
    const update = () => {
      const next = toasts.filter((t) => (id ? t.toasterId === id : !t.toasterId));
      setList((prev) =>
        prev.length === next.length && prev.every((item, i) => item === next[i]) ? prev : next,
      );
    };
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, [id]);

  const innerRef = React.useRef(null);
  const setRefs = React.useCallback(
    (node) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    },
    [forwardedRef],
  );

  const shown = list.length > 0;
  React.useEffect(() => {
    const el = innerRef.current;
    if (!shown || !el?.togglePopover) return;
    el.togglePopover({ force: true });
    return () => {
      try {
        el.togglePopover({ force: false });
      } catch {
        // Ignore if element is already torn down.
      }
    };
  }, [shown]);

  const ariaLabel = customAriaLabel ?? `${containerAriaLabel} alt+T`;
  if (!shown) {
    // Published sonner always mounts an empty 0-height landmark `<section>` when idle so the
    // accessibility tree exposes `region "Notifications alt+T"` with zero visible boxes or paint.
    return jsx(
      'section',
      {
        ref: setRefs,
        'aria-label': ariaLabel,
        'aria-live': 'polite',
        'aria-atomic': 'false',
        tabIndex: -1,
      },
      'idle',
    );
  }

  // Reset the UA popover's inset:0 and fit-content width. A short message and a
  // two-line message must share the same viewport-sized column in either order.
  const [vertical, horizontal] = position.split('-');
  const centered = horizontal === 'center';
  const containerStyle = {
    position: 'fixed',
    top: vertical === 'top' ? 24 : 'auto',
    bottom: vertical === 'bottom' ? 24 : 'auto',
    left: horizontal === 'right' ? 'auto' : 16,
    right: horizontal === 'left' ? 'auto' : 16,
    marginLeft: centered ? 'auto' : 0,
    marginRight: centered ? 'auto' : 0,
    marginTop: 0,
    marginBottom: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    width: 'calc(100% - 32px)',
    maxWidth: 356,
    borderWidth: 0,
    padding: 0,
    backgroundColor: 'transparent',
    overflow: 'visible',
  };

  return jsx(
    'section',
    {
      ref: setRefs,
      popover: 'manual',
      'aria-label': ariaLabel,
      'data-sonner-toaster': 'true',
      'data-sonner-theme': theme,
      'data-rich-colors': richColors ? 'true' : undefined,
      'data-invert': invert ? 'true' : undefined,
      className,
      style: containerStyle,
      children: list.slice(-visibleToasts).map((t) => {
      const mergedClassNames = { ...toastOptions?.classNames, ...t.classNames };
      const unstyled = t.unstyled ?? toastOptions?.unstyled ?? false;
      const showClose = t.closeButton ?? toastOptions?.closeButton ?? closeButton;
      const iconNode = t.icon ?? (t.type !== 'default' ? icons?.[t.type] : null);
      const titleNode = renderNode(t.title);
      const descNode = renderNode(t.description);

      return jsxs(
        'div',
        {
          role: 'status',
          'aria-live': 'polite',
          'data-sonner-toast': '',
          'data-type': t.type,
          'data-testid': t.testId,
          onClick: () => {
            if (t.dismissible !== false) dismiss(t.id);
          },
          className: cx(
            toastOptions?.className,
            mergedClassNames.toast,
            mergedClassNames[t.type],
            t.className,
            !unstyled && 'border-border bg-popover text-popover-foreground shadow-lg',
          ),
          style: unstyled ? {} : TOAST_CARD_STYLE,
          children: t.jsx
            ? [t.jsx]
            : [
                iconNode
                  ? jsx('span', {
                      'data-icon': '',
                      className: mergedClassNames.icon,
                      style: ICON_STYLE,
                      children: iconNode,
                    })
                  : null,
                jsxs('div', {
                  'data-content': '',
                  className: mergedClassNames.content,
                  style: CONTENT_STYLE,
                  children: [
                    titleNode != null
                      ? jsx('div', {
                          'data-title': '',
                          className: mergedClassNames.title,
                          style: TITLE_STYLE,
                          children: titleNode,
                        })
                      : null,
                    descNode != null
                      ? jsx('div', {
                          'data-description': '',
                          className: cx(
                            'text-muted-foreground',
                            toastOptions?.descriptionClassName,
                            t.descriptionClassName,
                            mergedClassNames.description,
                          ),
                          children: descNode,
                        })
                      : null,
                  ],
                }),
                t.cancel
                  ? isActionObject(t.cancel)
                    ? jsx('button', {
                        type: 'button',
                        'data-cancel': '',
                        className: cx('bg-muted text-muted-foreground', mergedClassNames.cancelButton),
                        style: ACTION_STYLE,
                        onClick: (event) => {
                          event.stopPropagation();
                          t.cancel.onClick(event);
                          dismiss(t.id);
                        },
                        children: t.cancel.label,
                      })
                    : t.cancel
                  : null,
                t.action
                  ? isActionObject(t.action)
                    ? jsx('button', {
                        type: 'button',
                        'data-button': '',
                        'data-action': '',
                        className: cx('bg-primary text-primary-foreground', mergedClassNames.actionButton),
                        style: ACTION_STYLE,
                        onClick: (event) => {
                          event.stopPropagation();
                          t.action.onClick(event);
                          dismiss(t.id);
                        },
                        children: t.action.label,
                      })
                    : t.action
                  : null,
                showClose
                  ? jsx('button', {
                      type: 'button',
                      'aria-label': toastOptions?.closeButtonAriaLabel ?? 'Close toast',
                      'data-close-button': '',
                      className: cx('text-muted-foreground', mergedClassNames.closeButton),
                      style: CLOSE_STYLE,
                      onClick: (event) => {
                        event.stopPropagation();
                        if (t.dismissible !== false) dismiss(t.id);
                      },
                      children: icons?.close ?? '×',
                    })
                  : null,
              ],
        },
        t.id,
      );
    }),
    },
    'open',
  );
});
