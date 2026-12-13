# Embedded roots: height from content (`fitsContent`)

> **TL;DR** Set `fitsContent = true` on a `BakeNativeRootView` to make it one section of a native screen. Its inner scroll is off, and its height follows the page's content height through `intrinsicContentSize` (iOS), `onMeasure` (Android) and `onContentHeight`.

Status: Done · Owner: gronxb · Date: 2026-12-12 · Type: reference

## Problem

A brownfield screen embeds a root between native rows, inside its own scroll view.
A root that scrolls itself nests one scroll in another and needs a fixed height.
The host must size the root to its page instead.

## Decision

We give the root a `fitsContent` property on iOS and Android. When it is true:

| Aspect | iOS (`native/uikit/Sources/BakeNativeRootView.swift`) | Android (`BakeNativeRootView.kt`) |
|---|---|---|
| Inner scroll | page scroll view disabled; the screen scrolls | page scroll locked |
| Height | `intrinsicContentSize.height` = content height | `onMeasure`: content height; `EXACTLY` wins, `AT_MOST` caps |
| Callback | `onContentHeight(CGFloat)` when it changes by more than 0.5 pt | `onContentHeight(Float)` in dp |
| Layout viewport | width of the view; height `max(safe height, screen height, 844)` | width of the view; height not updated in this mode: `0` when set before the first layout |
| Chrome | header, tab bar and safe-area insets off | the same |

The core reports content height from `bake_node_content_height`. Only width changes re-commit the layout, so the root does not grow by feedback.

SwiftUI has no dedicated surface: wrap `BakeNativeRootView` in a `UIViewRepresentable` and set `fitsContent` there. `BakeNativeRootSurface` in `examples/ios-brownfield/App/EmbeddedDemos.swift` does this.

- **Limits.** `vh` and `position: fixed` resolve against the layout viewport above, not the visible screen, so iOS and Android differ.
- **No inner scroll.** The page is fully laid out. Neither host sends a `scroll` host event in this mode, so virtual lists over `host.on('scroll')` do not page.

## Expected result

| # | Check | How | Expect | Seen |
|---|---|---|---|---|
| E1 | Both hosts expose the property and the callback | `grep -n "fitsContent\|onContentHeight" native/swift-public-api.txt native/android/kotlin-public-api.txt` | 4 lines, one of each per host | ✅ 2026-12-12 |
| E2 | iOS height comes from content | `native/uikit/Sources/BakeNativeRootView.swift:664` | `max(1, measuredContentHeight)` when `fitsContent` | ✅ 2026-12-12, read |
| E3 | iOS viewport height is not the view height | `native/uikit/Sources/BakeNativeRootView.swift:1806` | `max(safeFrame.height, max(UIScreen.main.bounds.height, 844))` | ✅ 2026-12-12, read |
| E4 | Android keeps the viewport height out of this mode | `native/android/bakenative/src/main/kotlin/com/bakenative/BakeNativeRootView.kt:2787` | `(!fitsContent && hDp != viewportHDp)`, then `if (!fitsContent) viewportHDp = hDp` | ✅ 2026-12-12, read |
| E5 | Neither host sends `scroll` in this mode | `grep -n "!self.fitsContent else" native/uikit/Sources/BakeNativeRootView.swift` and `BakeNativeRootView.kt:718` | iOS line 679 guards the `scroll` event; Android wraps it in `if (!fitsContent)` | ✅ 2026-12-12 |

## Not doing

- macOS and Windows: the GPUI desktop host has no `fitsContent`.
