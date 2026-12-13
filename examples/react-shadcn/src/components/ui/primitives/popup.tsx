// App-owned Radix stand-ins (this folder): the parts of Radix's API the shadcn/ui files use, on
// web standards that every BakeNative target has, so the shadcn files keep their class strings
// and change only the module they import. On native targets the published Radix overlays do not
// build: floating-ui reads `window`, `Element` and ResizeObserver, and the menus dispatch
// CustomEvents and collect their items with `Node` and MutationObserver.
//
// - The top layer (the Popover API) instead of a portal: content is a `popover` element rendered
//   where it is written, shown with `togglePopover({ force, source })`. `popover="auto"` closes
//   on a press outside and on Escape (light dismiss); the `toggle` event reports that close.
// - CSS anchor positioning instead of floating-ui: the trigger is wrapped in an element with an
//   `anchor-name`, the content sets `position-anchor` and its insets with `anchor()`, and flips
//   above the trigger when there is no room below (`position-try-fallbacks: flip-block`).
//   `side` is bottom or right (a submenu); `align` is start or end (center is start).
import * as React from 'react';
import * as Slot from '@radix-ui/react-slot';
import { useControllableState } from '../../../hooks/use-controllable-state';

export type PopupState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  anchor: string;
  source: React.RefObject<HTMLElement | null>;
  contentId: string;
  /** The trigger's id: a menu is named by its trigger (`aria-labelledby`), as in Radix. */
  triggerId: string;
};

export const PopupContext = React.createContext<PopupState | null>(null);

/** Provides a popup's state to its parts (for the other stand-in modules: the build checks a
 *  context provider only in the module that creates the context). */
export function PopupProvider({ value, children }: { value: PopupState; children?: React.ReactNode }) {
  return <PopupContext.Provider value={value}>{children}</PopupContext.Provider>;
}

export function usePopup() {
  const popup = React.useContext(PopupContext);
  if (!popup) throw new Error('A popup part is used outside its Root.');
  return popup;
}

/** A dashed-ident anchor name unique to this instance. */
export function useAnchorName() {
  return '--anchor-' + React.useId().replace(/[^A-Za-z0-9_-]/g, '');
}

export function usePopupState({
  open,
  defaultOpen,
  onOpenChange,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}): PopupState {
  const [value, setValue] = useControllableState({
    prop: open,
    defaultProp: defaultOpen ?? false,
    onChange: onOpenChange,
  });
  const anchor = useAnchorName();
  const source = React.useRef<HTMLElement | null>(null);
  const contentId = React.useId();
  const triggerId = React.useId();
  return { open: value, setOpen: setValue, anchor, source, contentId, triggerId };
}

/** A Root: the state its parts share. */
export function PopupRoot({
  children,
  ...state
}: {
  children?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return <PopupContext.Provider value={usePopupState(state)}>{children}</PopupContext.Provider>;
}

/** The anchor a popup is placed against: an element with the popup's `anchor-name` around its
 *  trigger. It is also the `source` of the show, so pressing the trigger again closes the popup
 *  instead of the light dismiss reopening it. */
export function PopupAnchor({
  popup,
  block,
  children,
  ...handlers
}: {
  popup: PopupState;
  /** A block-level anchor (`flex`), for a parent whose other child is the popup: next to an
   *  inline anchor the popup would sit on a line, whose static position native targets do not
   *  compute. */
  block?: boolean;
  children?: React.ReactNode;
} & Pick<
  React.ComponentProps<'span'>,
  'onPointerEnter' | 'onPointerLeave' | 'onPointerUp' | 'onContextMenu' | 'onFocus' | 'onBlur'
>) {
  return (
    <span
      data-slot="popup-anchor"
      ref={popup.source as React.RefObject<HTMLSpanElement>}
      className={block ? 'flex' : 'inline-flex'}
      style={{ anchorName: popup.anchor }}
      {...handlers}
    >
      {children}
    </span>
  );
}

/** A Trigger: the child (with `asChild`) or a <button> that opens and closes the popup. */
export function PopupTrigger({
  asChild,
  onClick,
  popupRole = 'dialog',
  ...props
}: React.ComponentProps<'button'> & { asChild?: boolean; popupRole?: 'dialog' | 'menu' | 'listbox' }) {
  const popup = usePopup();
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <PopupAnchor popup={popup}>
      <Comp
        type="button"
        id={popup.triggerId}
        aria-haspopup={popupRole}
        aria-expanded={popup.open}
        aria-controls={popup.contentId}
        data-state={popup.open ? 'open' : 'closed'}
        onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
          onClick?.(event);
          if (!event.defaultPrevented) popup.setOpen(!popup.open);
        }}
        {...props}
      />
    </PopupAnchor>
  );
}

/** Shows the popover element while `open`, and reports a light dismiss (a press outside, Escape)
 *  as a close. Nothing is asked of the element until the popup first opens. */
export function usePopover(open: boolean, onClose: () => void, source?: React.RefObject<HTMLElement | null>) {
  const ref = React.useRef<HTMLDivElement>(null);
  const shown = React.useRef(false);
  React.useEffect(() => {
    const el = ref.current as (HTMLDivElement & { togglePopover?: (options: object) => boolean }) | null;
    if (!el?.togglePopover || (!open && !shown.current)) return;
    shown.current = open;
    el.togglePopover({ force: open, source: source?.current ?? undefined });
  }, [open, source]);
  const onToggle = (event: React.ToggleEvent<HTMLDivElement>) => {
    if (event.newState === 'closed' && open) onClose();
  };
  return [ref, onToggle] as const;
}

// Radix props the stand-ins take and do not pass to the element.
export type PlacementProps = {
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
  alignOffset?: number;
  avoidCollisions?: boolean;
  collisionPadding?: number | object;
  sticky?: string;
  hideWhenDetached?: boolean;
  forceMount?: true;
  loop?: boolean;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onPointerDownOutside?: (event: Event) => void;
  onInteractOutside?: (event: Event) => void;
  onFocusOutside?: (event: Event) => void;
  arrowPadding?: number;
  updatePositionStrategy?: string;
};

/** The content of a popup: a popover in the top layer placed against `anchor`. */
export function PopupContent({
  popup,
  kind = 'auto',
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  alignOffset: _alignOffset,
  avoidCollisions: _avoidCollisions,
  collisionPadding: _collisionPadding,
  sticky: _sticky,
  hideWhenDetached: _hideWhenDetached,
  forceMount: _forceMount,
  loop: _loop,
  onOpenAutoFocus: _onOpenAutoFocus,
  onCloseAutoFocus: _onCloseAutoFocus,
  onEscapeKeyDown: _onEscapeKeyDown,
  onPointerDownOutside: _onPointerDownOutside,
  onInteractOutside: _onInteractOutside,
  onFocusOutside: _onFocusOutside,
  arrowPadding: _arrowPadding,
  updatePositionStrategy: _updatePositionStrategy,
  className,
  ...props
}: Omit<React.ComponentProps<'div'>, 'popover'> & PlacementProps & { popup: PopupState; kind?: 'auto' | 'manual' }) {
  const [ref, onToggle] = usePopover(popup.open, () => popup.setOpen(false), popup.source);
  const right = side === 'right' || side === 'left';
  const end = align === 'end';
  return (
    <div
      ref={ref}
      popover={kind}
      id={popup.contentId}
      data-state={popup.open ? 'open' : 'closed'}
      data-side={right ? 'right' : 'bottom'}
      data-align={end ? 'end' : 'start'}
      onToggle={onToggle}
      className={`${className ?? ''} inset-auto m-0 [&:not(:popover-open)]:hidden`}
      style={{
        // A popover is fixed in the top layer; this keeps it so over a class such as `absolute`.
        position: 'fixed',
        positionAnchor: popup.anchor,
        top: right ? 'anchor(top)' : `calc(anchor(bottom) + ${sideOffset}px)`,
        left: right ? `calc(anchor(right) + ${sideOffset}px)` : end ? undefined : 'anchor(left)',
        right: !right && end ? 'anchor(right)' : undefined,
        positionTryFallbacks: right ? 'flip-inline' : 'flip-block',
      }}
      {...props}
    />
  );
}

/** Radix's Portal: the top layer paints the content above the page wherever it is written. */
export function Portal({ children }: { children?: React.ReactNode; container?: unknown; forceMount?: true }) {
  return <>{children}</>;
}
