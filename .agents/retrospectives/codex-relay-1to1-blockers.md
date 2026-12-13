# Codex Relay True 1:1 Source Port — Blocker Ledger

Generated from copying the upstream `codex-relay` mobile `src/**` and `assets/**` verbatim into `examples/codex-relay/`, then running `tsc --noEmit` (688 errors, 325 `TS2307` missing module errors) and `bake build --target web,ios,android` immediately before any edits.

## Raw Baseline Measurements
- **`tsc --noEmit`**: 688 errors (`325 TS2307`, `198 TS7006`, `85 TS7031`, `20 TS18046`, `13 TS2591`, `11 TS2345`, `5 TS2304`, `4 TS7053`, `4 TS2882`, `3 TS7016`, `2 TS2339`, `2 TS2322`, `1 TS2769`).
- **`bake build --target web,ios,android`**: failed immediately with `Missing src/App.tsx. Export a screen as App or default for the react renderer.` (upstream uses Expo Router file-based entry `src/app/_layout.tsx`).
- **Pure JS/TS upstream packages (no RN/Expo shims needed)**:
  - `zod` (for verbatim `codex-relay/api-schema`)
  - `@tanstack/react-query`, `@tanstack/react-query-persist-client`, `@tanstack/query-async-storage-persister`
  - `@legendapp/state` (pure observable store; only `persistence.ts` swaps MMKV -> `native/kv-storage`)
  - `base64-js`, `tailwind-merge`, `clsx`, `class-variance-authority`, `@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `lucide-react`

---

## Category A — General-Purpose Core Gaps (Vendor-Neutral)

1. **A1. `ScrollView` imperative handle (`scrollTo`, `scrollToEnd`) & standard scroll props**
   - **Where blocked**: `MessageTimeline.tsx`, `ChatComposer.tsx`, `ThreadList.tsx`, `SettingsScreen.tsx`, workspace preview tabs.
   - **Root cause**: `packages/react/components.js` `ScrollView` forwards raw DOM/host ref without imperative `{ scrollTo({ x, y, animated }), scrollToEnd({ animated }) }` across Web + Signal Engine (`host-runtime.js` already has `scrollTo(x, y, smooth)` on host elements!), and `primitives.contract.js` rejects standard RN `ScrollView` props (`keyboardShouldPersistTaps`, `keyboardDismissMode`, `onContentSizeChange`, `scrollEnabled`, `bounces`, `scrollEventThrottle`, `contentInsetAdjustmentBehavior`, `automaticallyAdjustKeyboardInsets`, `refreshControl`).
   - **Vendor-neutral core fix**: Add imperative `scrollTo` / `scrollToEnd` on `ScrollView` (via `useImperativeHandle` calling `el.scrollTo(...)` on both Web and native Signal Engine) + accept/wire standard `ScrollView` props in `packages/react/components.js`, `packages/react/primitives.contract.js`, `packages/react/index.d.ts` (and mirror in `@bake-native/octane`).

2. **A2. `TextInput` imperative handle (`focus`, `blur`, `clear`, `isFocused`) + standard props + multiline auto-grow**
   - **Where blocked**: `ChatComposer.tsx`, `ThreadDrawerContent.tsx` (search input), `ChatScreen.tsx` (pairing manual URL modal, rename thread modal), `SettingsScreen.tsx`, `WorkspaceFileEditor`.
   - **Root cause**: `packages/react/index.d.ts` omits `placeholderTextColor`, `autoCapitalize`, `autoCorrect`, `spellCheck`, `textAlignVertical`, `scrollEnabled`, `selectionColor`, `onContentSizeChange`, `onSelectionChange`, `submitBehavior`, `blurOnSubmit`, `allowFontScaling`, `maxFontSizeMultiplier`; `primitives.contract.js` throws on those props in checked mode; `TextInput` web `<input>/<textarea>` doesn't apply `placeholderTextColor` or expose `{ focus, blur, clear, isFocused }` reliably across web/native.
   - **Vendor-neutral core fix**: Expose standard `TextInput` props and imperative methods in `packages/react/components.js`, `packages/react/primitives.contract.js`, `packages/react/index.d.ts` (and mirror in `@bake-native/octane`), plus handle `placeholderTextColor` on web and native.

3. **A3. `Pressable` (`hitSlop`, `onLongPress`), `Text` (`selectable`, `ellipsizeMode`, `allowFontScaling`, `maxFontSizeMultiplier`), `View` (`pointerEvents`)**
   - **Where blocked**: Used across 40+ upstream components (`ChatShellHeader.tsx`, `MessageBubble.tsx`, `ThreadList.tsx`, `ChatComposer.tsx`, `SettingsScreen.tsx`, `WorkspacePreviewSurface.tsx`, etc.).
   - **Root cause**: `primitives.contract.js` fails closed on `hitSlop`, `onLongPress`, `selectable`, `ellipsizeMode`, `allowFontScaling`, `maxFontSizeMultiplier`, `pointerEvents`.
   - **Vendor-neutral core fix**: Support `hitSlop`, `onLongPress` on `Pressable`, `selectable`, `ellipsizeMode`, `allowFontScaling`, `maxFontSizeMultiplier` on `Text`, and `pointerEvents` on `View` (translating `pointerEvents` to CSS `pointerEvents` and `selectable` to `userSelect`) in `packages/react/primitives.js`, `packages/react/primitives.contract.js`, `packages/react/index.d.ts` (and mirror in `@bake-native/octane`).

4. **A4. `rn-style.js` standard RN style properties (`transform` array syntax, `pointerEvents`, `borderCurve`, `fontVariant`, `textAlignVertical`, `userSelect`)**
   - **Where blocked**: `KeyboardAvoidingView` / `KeyboardStickyView` themselves emit `{ transform: [{ translateY: -pad }] }` which `rn-style.js` rejects in checked mode (currently `rn-style.js` only accepts CSS transform strings)! Upstream also uses `transform: [{ translateX }, { translateY }, { scale }, { rotate }]`, `borderCurve: "continuous"`, `fontVariant: ["tabular-nums"]`, `textAlignVertical: "top"`.
   - **Vendor-neutral core fix**: Extend `packages/core/rn-style.js` + `packages/core/rn-style.d.ts` to convert RN `transform` arrays (`[{ translateX, translateY, scale, scaleX, scaleY, rotate }]`) to CSS transform strings cleanly, accept `borderCurve` (`continuous` / `circular`), `fontVariant` (`tabular-nums` -> `fontVariantNumeric: 'tabular-nums'`), `textAlignVertical`, and `pointerEvents`.

5. **A5. `Alert.alert` multi-button confirmation dialogs (`Cancel` / destructive confirm)**
   - **Where blocked**: `workspace-file-editor.tsx` (Discard changes?), `ThreadDrawerContent.tsx` (Archive thread), `SettingsScreen.tsx` (Sign out), `ChatScreen.tsx` (Rewind confirmation, destructive actions).
   - **Root cause**: `packages/core/rn-apis.js` `Alert.alert` only invokes `buttons[0].onPress()` when `buttons.length === 1` and silently drops 2+ button confirm dialogs.
   - **Vendor-neutral core fix**: Wire 2+ button `Alert.alert` through `BakeDialogs.confirm` (native) / `globalThis.confirm` (web), invoking the confirm/destructive button's `onPress` on OK and cancel button's `onPress` on Cancel.

6. **A6. `Image` `source` with `headers` (authenticated image attachments)**
   - **Where blocked**: `MessageBubble.tsx`, `image-viewer.tsx` (`source={{ uri, headers: codexRelayImageRequestHeaders() }}`).
   - **Root cause**: `packages/core/image-props.js` throws if `source` has any key other than `uri` (`Object.keys(source).length === 1`).
   - **Vendor-neutral core fix**: Allow optional `headers?: Record<string, string>` (and `cache` / `width` / `height`) on `Image` `{ uri }` source in `packages/core/image-props.js` and `packages/react/index.d.ts`.

7. **A7. `useSafeAreaInsets` / numeric safe-area insets**
   - **Where blocked**: 14 upstream files import `useSafeAreaInsets` from `react-native-safe-area-context` (`ChatShell.tsx`, `MessageTimeline.tsx`, `ChatComposer.tsx`, `SettingsScreen.tsx`, `bottom-sheet.tsx`, `DrawerLayout`, etc.) for dynamic padding/offset calculations alongside `<SafeAreaView>`.
   - **Vendor-neutral core fix**: Export `useSafeAreaInsets()` from `@bake-native/react` (and `@bake-native/octane` 1:1) reading `globalThis.__bnSafeArea` (updating on host safe-area change events, defaulting to `{ top: 0, right: 0, bottom: 0, left: 0 }` on web/first-frame bake) and publish safe-area insets from `BakeNativeRootView.swift` when `safeAreaInsets` changes.

8. **A8. `Keyboard.dismiss()` & `useKeyboardState(selector?)` compatibility**
   - **Where blocked**: `workspace-file-editor.tsx`, `ChatComposer.tsx`, `ChatShell.tsx`, `bottom-sheet.tsx` call `useKeyboardState((state) => state.isVisible && state.height > 120)` and `Keyboard.dismiss()`.
   - **Root cause**: `@bake-native/react` `useKeyboardState()` takes no selector and returns `{ visible, height, ... }` (whereas `isVisible` is the alias used by upstream).
   - **Vendor-neutral core fix**: Keep `visible` as canonical on `KeyboardState`, and support optional selector argument in `useKeyboardState(selector?)` if appropriate (or minimal 1-line app diff reading `kb.visible`).

---

## Category B — `bake add` Registry Modules / Views Needed

All of these are **already present** in `registry/modules/` or need targeted vendor-neutral extensions:

1. **Already installed in `examples/codex-relay/native/`**:
   - `kv-storage` (`createKvStorage` — replaces `react-native-mmkv` across `persistence.ts`, `secure-transport.ts`, `codex-relay-server-url-storage.ts`, `query-persistence.ts`, `store-review-gate.ts`, `workspace-runtime-preferences-cache.ts`, `pairing-trial.ts`). Note: `createKvStorage` has `.delete(key)` while MMKV v4 uses `.remove(key)`; adding `.remove(key)` alias or adapting the 7 call sites cleanly resolves this.
   - `clipboard` (`Clipboard.writeText` / `readText` — replaces `expo-clipboard`).
   - `linking` (`Linking.openURL` / `getInitialURL` / `openSettings` — replaces `expo-linking` and `expo-web-browser`).
   - `camera-view` (`CameraView` — replaces `expo-camera` QR scanner).
   - `web-view` (`WebView` — replaces `react-native-webview` and `@webview-bridge/react-native`).
     - **Registry view extension needed (B1)**: `BakeWebView.swift` already supports `evalJs` + `evalId`, `injectedJavaScript`, and `window.ReactNativeWebView.postMessage`, but `registry/modules/web-view` does not yet expose `injectedJavaScriptBeforeContentLoaded` or `evalJs`/`evalId` (imperative `injectJavaScript`) across `BakeWebView.swift`, `WebView.kt`, `types.ts`, `render.tsx`, and `render.web.tsx`. Adding these vendor-neutral capabilities enables the unmodified upstream `workspace-code-editor-html.ts` (Monaco+Shiki) and `workspace-ssh-terminal-html.ts` (Ghostty WASM) to run bidirectionally!
   - `enriched-markdown` (`EnrichedMarkdown` — replaces `react-native-enriched-markdown` display view).
     - **Registry view check (B2)**: Verify `EnrichedMarkdown` supports upstream `markdownStyle` keys (e.g., `onLinkPress`, streaming Korean text, height updates).
2. **Existing registry modules to install via `bake add`**:
   - `haptics` (`Haptics.impact`, `Haptics.notification`, `Haptics.selection` — replaces `expo-haptics`; guard with `import.meta.env.BAKE_TARGET !== 'windows'` per module contract).
   - `notifications` (`Notifications` + dependency `permissions` — replaces `expo-notifications`).
   - `file-system` (`FileSystem` — replaces `expo-file-system/legacy` image download/cache in `MessageBubble.tsx`).
   - `store-review` (`StoreReview` — replaces `expo-store-review` in `store-review-prompt.ts`).
   - `app-info` (`AppInfo` — replaces `expo-constants` app version/build info).
   - `lifecycle` (optional: for foreground/background app state refresh in `ChatScreen.tsx`).

---

## Category C — Minimal App-Level Import / API Migration Diffs

Keeping 100% of upstream business logic, API client, E2EE (`secure-transport.ts`), SSE stream dispatcher (`thread-run-stream.ts`), server-state hydration/React Query (`server-state.ts`, `server-state-messages.ts`, `server-state-hydration.ts`), `@legendapp/state` stores (`chat-store.ts`, `pinned-thread-store.ts`, `workspace-preview-store.ts`), components, and visual tokens verbatim:

1. **Entry point & router (`src/App.tsx` + `src/lib/app-router.tsx`)**:
   - Provide `src/App.tsx` wrapping upstream `_layout.tsx` (`PersistQueryClientProvider`, `IpadSplitLayoutProvider`, screen navigation state for `(drawer)`/`chat`, `pair`, `settings`, `image-viewer`, `ssh`, `workspace-file-editor`, `preview`) without `expo-router`.
   - Preserve `DrawerLayout` permanent sidebar (wide) / overlay drawer (compact) behavior directly on `@bake-native/react` primitives.
2. **Styling (`src/index.css` + `StyleSheet` imports)**:
   - Replace `import { StyleSheet } from "react-native-unistyles"` -> `import { StyleSheet } from "@bake-native/react"`.
   - Replace `src/global.css` (`@import "uniwind"`, `@plugin "tailwindcss-animate"`) with BakeNative Tailwind v4 `src/index.css` (`@import 'tailwindcss/utilities.css' source(none); @source './';` + upstream `@theme` tokens & CSS `@keyframes` animations, **zero** `css.webOnly`).
3. **Icons (`src/components/ui/icon.tsx`)**:
   - Swap `lucide-react-native` -> `lucide-react` (identical icon names and JSX props).
4. **Animations (`react-native-reanimated` & `react-native-gesture-handler`)**:
   - Replace Reanimated entering/exiting/pulsing/spin/spring/track transitions (`PowerTrack.tsx`, `RunningFooter.tsx`, `FastToggle.tsx`, `MessageTimeline.tsx`, `AppToast`, `animated-icon.tsx`) with CSS `@keyframes` / `transition` classes and React state / `ViewRef` — zero `react-native-reanimated` or `react-native-worklets` runtime dependency.
   - Replace `GestureDetector` / `Gesture.Pan` (sidebar resize handle, power track drag, image viewer zoom/dismiss) with `@bake-native/react` `Pressable` / pointer/layout interactions.
5. **Networking & SSE (`src/lib/codex-relay-api.ts`)**:
   - Replace `react-native-direct-fetch` / `react-native-nitro-fetch` / `react-native-sse` with standard `fetch` (which BakeNative's `signal-fetch.js` backs natively with `HttpStream` real-time `response.body.getReader()` streaming for `Accept: text/event-stream` on iOS/Android/macOS/Windows AND standard `fetch` on Web!).
   - Copy upstream `packages/codex-relay/src/api-schema.ts` verbatim into `src/lib/api-schema.ts` and map `"codex-relay/api-schema": ["./src/lib/api-schema.ts"]` in `tsconfig.json` `paths` (zero hand-rewritten types!).
6. **Bottom Sheet, Lists, Select, WebView Bridge, Image**:
   - `components/ui/bottom-sheet.tsx`: implement `AppBottomSheet` directly on `@bake-native/react` `Modal` + `ScrollView` + `TextInput` + CSS sheet-up animation (replacing `@gorhom/bottom-sheet`).
   - `MessageTimeline.tsx` / `ThreadList.tsx` / `ChatComposer.tsx` suggestions: use `@bake-native/react` `ScrollView` / `List` (replacing `@legendapp/list`).
   - `components/ui/select.tsx`: implement on `@bake-native/react` `Pressable` + `Modal` (replacing `@rn-primitives/select` / `@rn-primitives/portal`).
   - `workspace-code-editor-bridge.ts` & `workspace-ssh-terminal-bridge.ts`: implement thin `@webview-bridge/web`-compatible JSON-RPC bridge over `native/web-view` (`WebView` `onMessage` + `injectJavaScript`) so the unmodified upstream `workspace-code-editor-html.ts` and `workspace-ssh-terminal-html.ts` execute verbatim!
   - `expo-image` -> `@bake-native/react` `Image`.
   - `EnrichedMarkdownTextInput` (in `ChatComposer.tsx`) -> `@bake-native/react` multiline `TextInput` preserving `@file` and `$skill` suggestion popovers and mention insertion logic verbatim.
   - `empty-state.ios.tsx` (`@expo/ui/swift-ui`) -> use the shared cross-platform `empty-state.tsx`.
   - `hot-updater.ts` (`@hot-updater/react-native`) -> cleanly disable OTA client when no HotUpdater runtime is present (upstream already checks `if (hotUpdater === null)` everywhere!).
   - `expo-image-picker` -> graceful unsupported notice on native/web (or file input on web) without crashing.
   - `MessageBubble.tsx` `shiki` code highlighting -> clean monospace syntax-styled code blocks + `EnrichedMarkdown`.

---

## Resolution Summary (Core, UIKit, Registry & App)

Every genuine blocker uncovered during `tsc`, 5-target `bake build`, Chromium E2E, and live iOS Simulator QA against the local `codex-relay` relay server (`http://127.0.0.1:8787`) was resolved cleanly in BakeNative core or vendor-neutral registry modules/views:

### Core & Compiler Fixes (Vendor-Neutral)
1. **`packages/core/rn-style.js` & `packages/core/rn-style.d.ts`**: Added `pointerEvents: 'auto' | 'none'` (unit tested in `packages/core/rn-style.test.ts`).
2. **`packages/core/rn-apis.js`**: Upgraded 2+ button `Alert.alert` dialogs to invoke `BakeDialogs.confirm` / `await globalThis.confirm` asynchronously (`global-confirm-sync` compliant; unit tested in `packages/core/rn-style.test.ts`).
3. **`packages/core/fail-closed.ts`**: Replaced backtracking string-literal regex in `hostEmitIssues` with a linear scanner using `stringEnd` + fast-path, fixing `RangeError: Maximum call stack size exceeded` on multi-MB string literals (14 MB Monaco HTML bundle; 29/29 passing in `packages/core/fail-closed.test.ts`).
4. **`packages/react/compiler.ts`**: Added static `SpreadElement` style validation (`{ ...StyleSheet.absoluteFillObject }`), allowed `undefined` branches in style & `accessibilityState` expressions, and tracked function parameters in `bindings()` for reusable component `style` prop forwarding while preserving fail-closed checks at call sites.
5. **`packages/react/host-calls.ts`**: Fixed `Pressable` host-call rewrite bypassing `PressableDynamic` when `style` or `children` is a forwarded variable/prop holding a render callback at runtime (red-first test in `packages/react/host-calls.test.ts`).
6. **`packages/react/primitives.js`**: Applied `WebkitLineClamp`, `display: '-webkit-box'`, `WebkitBoxOrient: 'vertical'`, `overflow: 'hidden'` (without `whiteSpace: 'nowrap'`) for `Text` `numberOfLines > 0` on native targets, matching Chromium/web without horizontal flex overflow.
7. **`packages/react/components.js` & `packages/octane/rn-components.tsrx` (+ `.d.ts` parity)**:
   - Added imperative `ScrollViewHandle` (`scrollTo`, `scrollToEnd`, `getScrollableNode`).
   - Switched `KeyboardAvoidingView` / `KeyboardStickyView` transforms to valid CSS `translateY(...)px` strings.
   - Sized `Modal` to fill the full viewport (`position: 'fixed'`, `top/right/bottom/left: 0`, `100vw × 100dvh` on native / `100% × 100%` on web, `maxWidth/maxHeight: 'none'`, `margin: 0`, `padding: 0`) regardless of tree nesting (red-first test in `packages/react/primitives.test.ts`).
8. **`native/uikit/Sources/BakeUIKitHost.swift`**: Clamped `cb.set_scroll_to` `UIScrollView.setContentOffset` to `[0, max(0, contentSize - bounds + adjustedContentInset)]` so `scrollToEnd()` matches CSSOM clamping instead of scrolling past content end.
9. **`native/uikit/Sources/BakeNativeRootView.swift`**: Fixed `applyHoistedModalFrame()` to restore original ancestor offsets (`bakeHoistedOriginOffset`) when hoisting a deeply nested `BakeModalView` into `BakeModalViewController.view`, preventing modals mounted inside bottom composers from being shifted offscreen by `(-ox, -oy)`.

### Registry Views & Modules (`bake add` / `bake upgrade`)
1. **`web-view` (`1.0.0 → 1.1.0`)**: Added `injectedJavaScriptBeforeContentLoaded`, `evalJs`, and `evalId` across `native/uikit/Sources/BakeWebView.swift`, `native/android/.../BakeWebView.kt`, `native/uikit-tests/CameraAndWebViewTests.swift`, and `registry/modules/web-view/*`, powering the verbatim Monaco code editor and Ghostty WASM SSH terminal.
2. **`enriched-markdown` (`1.0.1 → 1.0.2`)**: Computed unwrapped `naturalWidth` in `EnrichedMarkdown.swift` so shrink-to-fit containers (e.g., right-aligned user chat bubbles with `maxWidth: "82%"`) size accurately instead of collapsing to a sibling's narrow width.
3. **Installed vendor-neutral registry modules into `examples/codex-relay/native/`**: `haptics`, `notifications`, `permissions`, `file-system`, `store-review`, `app-info`, `lifecycle` alongside existing `kv-storage`, `clipboard`, `linking`, `camera-view`, `web-view`, `enriched-markdown`.

### App-Level Production Fixes Uncovered on Real Live Data
1. **Hardware async E2EE decryption (`src/lib/secure-transport.ts` + `src/lib/codex-relay-api.ts`)**: Used BakeNative's built-in background-thread CryptoKit/javax.crypto `native.Crypto.aesGcmDecryptAsync` for API responses (with `<2048`-byte sync guard and `@noble/ciphers` fallback), avoiding 60s pure-JS AES-GCM stalls and C ABI sync buffer truncation on 63.7 MB threads.
2. **Tail-windowed timeline (`src/components/chat/MessageTimeline.tsx`) & query-cache size guard (`src/lib/query-persistence.ts`)**: Windowed initial render to the latest 30 messages with on-demand `"Show earlier messages"` expansion (handling a 181 MB / 9,940-message real thread at 0% idle CPU instead of allocating 22.8 GB of offscreen `UITextView` backing stores) and guarded `UserDefaults` cache persistence at 1.5 MB.
3. **Immediate drawer navigation (`src/components/chat/ThreadDrawerContent.tsx`)**: Dispatched `selectThread`, `openSettings`, and `openSsh` immediately instead of scheduling an idle task that was cancelled on modal unmount, and clamped drawer thread titles to 1 line.

### Verification Results
- **Typecheck**: `tsc -p examples/codex-relay/tsconfig.json --noEmit` — 0 errors.
- **5-target build**: `bake build --root examples/codex-relay --target web,ios,android,mac,windows --bake` — all 5 targets succeeded with `css.webOnly: 0`.
- **Live iOS Simulator QA**: Paired live against the local `codex-relay` relay server (`http://127.0.0.1:8787`), verified relaunch session persistence, Chat timeline + real-time Korean SSE streaming via `EnrichedMarkdown`, keyboard-up composer, Power/Ultra/Advanced/Permissions/Add sheets, Thread Drawer, Settings, and Workspace Preview (Git, Files + Monaco File Editor, Markdown, Web, live PTY SSH).
- **Chromium E2E**: `tests/e2e/codex-relay/flow.e2e.ts` passed against an in-test real E2EE relay server (zero app fixtures) across Pairing, Chat, Power, Permissions, Thread Drawer, Settings, and Workspace Preview.
- **Repo Checks & XCTests**: All 16 stages of `pnpm check --quick`, all 6 repo guard scripts (`check-module-copies`, `check-no-objc`, `check-repo-rules`, `check-js-api`, `check-swift-api`, `check-kotlin-api`), and all 19 iOS UIKit XCTests (`CameraAndWebViewTests` 5/5, `KeyboardAvoidanceTests` 4/4, `TextParityTests` 10/10) passed.
- **Physical Device Install**: Built & installed `iOSBrownfield` onto a physical iPhone 12.
