# App-owned shadcn/ui components

These are `@octanejs/shadcn` (Radix base, `radix-nova` style) installed as source, the way the
shadcn CLI installs components into an app. The class strings are the package's, verbatim, except
where a comment says otherwise. Two changes make them build for native targets:

- **No props spread.** Upstream passes `{...props}` to the host element; native targets reject a
  spread whose keys are unknown at build time (`markup-spread`). Each component names the props
  it forwards.
- **Host elements instead of Radix primitives.** `@octanejs/radix` builds element descriptors
  (`createElement`, `cloneElement`), which Octane's universal (native) runtime does not provide.
  Switch and Checkbox are `<div role="switch|checkbox" tabindex="0">` (the Rust core does not draw
  element children of a `<button>`, such as the thumb or the check mark, on macOS) and Tabs are
  `<button role="tab">`s, with the `role`, `aria-*` and `data-state` attributes the primitives set,
  so the same selectors style them.
- **Overlays in the top layer.** Dialog (and AlertDialog through `role="alertdialog"`), Sheet (the
  bottom side is the Drawer), DropdownMenu, Popover, Tooltip, the command palette and the toaster
  are popovers (the Popover API), rendered next to what opens them: the top layer paints them
  above the page without a portal. Anchored popups are placed with CSS anchor positioning
  (`anchor.tsrx`: `anchor-name` on the trigger, `anchor()` and `position-try-fallbacks` on the
  popup). A press outside or Escape closes them (light dismiss); the scrim of a modal is its
  `::backdrop`. There is no focus trap (native targets have no focus API).
- **Families @octanejs/shadcn wraps a library for** (Command, Calendar, Sonner) are app-owned in the
  shadcn style: `command.tsrx`, `calendar.tsrx` (month names written out: no `Intl` on Android or
  Windows), `sonner.tsrx`.

shadcn/ui is MIT licensed (LICENSE.upstream, copied from the package). `cn` comes from the package (`@octanejs/shadcn/cn`). Icons are inlined Lucide paths (ISC).
See the "shadcn/ui" guide in the docs for what works on each target and why.
