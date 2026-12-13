# Third-party shadcn packages on native

> **TL;DR** `vaul`, `react-resizable-panels`, `input-otp`, `cmdk`, `embla-carousel-react`, `react-day-picker`, `next-themes` and `sonner` resolve to stand-ins in `packages/react/compat/` on native targets. Drawer, Resizable, Input OTP, Command, Carousel, Calendar and Sonner run as the CLI wrote them.

Status: Accepted · Owner: gronxb · Date: 2026-12-12 · Type: reference

Part of [React shadcn/ui on native](../react-shadcn-native.md).

## Problem

These packages read `window` and `document`, use DOM observers, inject `<style>` or `<script>`, or dispatch DOM events.
None of that exists on native targets, so the published packages do not build there.

## Decision

Each stand-in follows one major version (`NATIVE_MODULES`, `packages/react/compiler.ts`). Options it cannot honour throw instead of doing nothing.

| Package (major) | On the web | On native | Throws |
|---|---|---|---|
| `vaul` (1) | Radix Dialog plus drag physics, snap points, background scaling | `@radix-ui/react-dialog` with `data-vaul-*`, `direction`, `dismissible`, `onClose` | `onDrag`, `onRelease`, `closeThreshold`, `handleOnly`, `scrollLockTimeout`; `snapPoints`, `activeSnapPoint`, `setActiveSnapPoint`, `fadeFromIndex`, `snapToSequentialPoint`, `Handle.preventCycle`; `shouldScaleBackground`, `setBackgroundColorOnScale`; `NestedRoot`, `fixed`, `onAnimationEnd`, a custom `container` |
| `react-resizable-panels` (4) | DOM measurement, ResizeObserver, localStorage | `Group`, `Panel`, `Separator`, imperative refs; percentage `flex-grow`; `minSize` / `maxSize` / `collapsible`; pointer-capture drag; keys (5 %, Home, End, Enter) | pixel numbers, `px`, `em`, `rem`, `vh`, `vw`; `resizePreviewMode`, `snapSizes`, `Grid`, `Workspace`, merged `style`; `useDefaultLayout` without `storage` |
| `input-otp` (1) | `<noscript>`, `<style>`, `selectionchange`, DOM `Event` | a transparent `<input>` over the slots feeding `OTPInputContext` (or `render`): `char`, `placeholderChar`, `isActive`, `hasFakeCaret`; `pattern`, `onComplete` | `pasteTransformer`, `noScriptCSSFallback`, `pushPasswordManagerStrategy` other than `"none"`, `textAlign` other than `"left"`, `nonce`, merged `style` |
| `cmdk` (1) | DOM queries, ResizeObserver, synthetic events | `Command` with `Input`, `List`, `Empty`, `Group`, `Item`, `Separator`, `Loading`, `Dialog`; `defaultFilter`, `useCommandState`; filtering, group and separator hiding; ArrowUp/Down, Home, End, Enter, Ctrl+N/J/P/K; `cmdk-*` attributes | `asChild`, Dialog `container` |
| `embla-carousel-react` (8) | `document`, ResizeObserver, IntersectionObserver, scroll physics | `useEmblaCarousel` moving the track through element handles on x and y; swipe; `scrollPrev` / `scrollNext` / `scrollTo`, `canScrollPrev` / `canScrollNext`, `selectedScrollSnap`, `scrollSnapList`, `reInit`, `on` / `off` | `plugins`, `dragFree`, `breakpoints`, custom `container` / `slides`, `direction: 'rtl'`, `slidesToScroll: 'auto'`, custom `align` and watch callbacks, `inViewThreshold`, `internalEngine()` |
| `react-day-picker` (10) | `<table>` with positioned cells, DOM helpers | `DayPicker`, `DayButton`, `getDefaultClassNames`, `useDayPicker`, formatters, labels; ARIA grid; `single` / `multiple` / `range`; multi-month; matchers; custom components; grid keys | `captionLayout` other than `'label'`, `showWeekNumber`, `animate`, `broadcastCalendar`, `ISOWeek`, non-Latin `numerals`, `dir: 'rtl'`, non-UTC `timeZone`, `styles`, `modifiersStyles` |
| `next-themes` (0) | `matchMedia`, `localStorage`, inline `<script>` / `<style>` | `ThemeProvider`, `useTheme`: BakeNative's color scheme; theme class or `data-*` on `document.documentElement` (`__bakePageHtml`) | `storageKey`, `nonce`, `scriptProps`, `disableTransitionOnChange`, an invalid `attribute` |
| `sonner` (2) | `document`, `window`, `<style>`, swipe, inline style spreads | `Toaster`, `toast` (all variants, `promise`, `dismiss`, `getHistory`, `getToasts`), `useSonner` over a manual popover, `display: none` while idle (no box on the first screen) | `hotkey`, `swipeDirections`, `offset`, `mobileOffset`, `dir: 'rtl'`, an invalid `position` / `theme` / `visibleToasts`, toast `style` keys other than `--*` custom properties, inline button styles |

recharts has no stand-in: the gallery's Chart demo draws the same data with boxes on native targets.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | The stand-ins render and fail closed as listed | `pnpm exec vitest run packages/react/compat.test.ts` | `16 passed`, 0 failed | ✅ 2026-12-12 |
| E2 | Each package resolves to its stand-in at the listed major | `packages/react/compiler.ts:73` | `vaul` 1, panels 4, `input-otp` 1, `cmdk` 1, embla 8, day-picker 10, `next-themes` 0, `sonner` 2 | ✅ 2026-12-12 |
| E3 | No shadcn file using them imports `./primitives/` or is an app-owned rewrite | `pnpm exec vitest run tests/parity/shadcn-burndown.test.ts` | `3 passed` | ✅ 2026-12-12 |
