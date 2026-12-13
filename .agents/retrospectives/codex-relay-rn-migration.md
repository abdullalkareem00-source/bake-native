# Retrospective: Porting `gronxb/codex-relay` (React Native / Expo → BakeNative)

> **Purpose:** Record every failure mode, core gap, and hard-won lesson from porting a real production React Native / Expo app (`codex-relay`) to BakeNative. This document is the source specification for a future `rn-migration` agent skill and continuous migration-readiness evaluation rubric.

---

## 1. Why `codex-relay` Could Not Be Ported in One Shot

The port took multiple corrective iterations across two distinct failure axes:

1. **Migration Process & Agent Failure Modes** — errors caused by *how* we ported (inventing UI from memory instead of golden-diffing the running source app, rewriting service/protocol logic instead of keeping it verbatim, masking live failures behind fixture fallbacks, and skipping real-device interactive QA).
2. **Genuine BakeNative Core Engine Gaps** — real capabilities a production RN app relies on that BakeNative did not yet provide (or had subtle native runtime bugs in) when the port began.

Separating these two cleanly lets us improve **both**: turn Axis 1 into strict skill rules & eval gates, and turn Axis 2 into a prioritized BakeNative core roadmap.

---

## 2. Axis 1 — Migration Process Failure Modes (Future `rn-migration` Skill Rules)

### 2.1 Building UI from code reading / memory instead of running the source app first
- **What went wrong:** Early screens (`pair.tsx`, `ChatModelPickerSheet`, `Toast`, `ChatControlRail`) were authored by reading source code and guessing layout/copy, producing a noticeably different visual design (missing live QR camera on initial flow, abbreviated `GPT-6-Astra M` instead of `GPT-6-Astra Medium`, hardcoded `Low/Med/High` without `Ultra` gradient/halo/sparkles, top-anchored green toast instead of bottom translucent spring pill, missing `Advanced` 3-accordion sheet).
- **Skill rule:** **Capture running source goldens BEFORE writing a single line of ported UI.** Enumerate *every* route, modal/bottom sheet, drawer, empty/loading/error/streaming state, and multi-pane tab (e.g. `File`, `Git`, `Markdown`, `Web`, `SSH`), capture screenshots of the original RN app on a simulator/device, and treat visual regression against those goldens as the acceptance gate.

### 2.2 Rewriting service & protocol code instead of keeping it verbatim
- **What went wrong:** Instead of copying upstream's protocol/state modules (`secure-transport.ts`, `codex-relay-api.ts`, `model-picker-options.ts`, `server-state.ts`) nearly verbatim and swapping only the storage/crypto/fetch adapters, we rewrote simplified versions. That introduced:
  - Async E2EE `nextMobileCounter` clobbering during concurrent encrypt/decrypt (`decryptResponsePayloadAsync` writing stale full session back over `NEXT_MOBILE_COUNTER_KEY`).
  - Dropping 3 of 6 message roles (`status`, `tool`, `reasoning`) and 4 of 9 SSE event types (`input_request.*`, `goal.updated`, `preview_target.detected`).
  - Missing `POST /v1/threads/:id/runs/stream` `{}` attach for already-running threads, missing `POST /v1/threads/:id/input` steering, missing premature-EOF recovery, and missing `details.replacesMessageId` dedup.
  - Hardcoding `ReasoningEffort = 'low' | 'medium' | 'high'` and `serviceTier: 'fast'` instead of parsing dynamic `supportedReasoningEfforts` (`minimal..ultra`) and `serviceTiers` (`id: 'priority'`).
- **Skill rule:** **Keep business/service/protocol code verbatim.** Only replace platform boundary modules (storage, crypto, camera, webview, keyboard, navigation/sheets, animations). Never "simplify" wire schemas, enum lists, or state machines during a port.

### 2.3 Silent fixture/demo fallbacks hiding broken live networking & persistence
- **What went wrong:** Demo mode / fixture fallbacks (fake `"Mark Approved"` button, silent offline fallback, non-upstream `"Started new chat"` toasts, hardcoded fixture model ID `'gpt-5.3-codex'`) made headless unit tests pass while hiding real-device failures: iOS ATS blocking LAN HTTP, missing `NSLocalNetworkUsageDescription`, Android cleartext HTTP disabled, and cold-relaunch session loss.
- **Skill rule:** **Live-first, fail-closed in app builds.** Fixture data is allowed *only* via explicit test props/entrypoints (`allowFixtureApproval = false` by default). Real app launches must talk to the real backend and surface real errors loudly.

### 2.4 Stopping at build + unit tests instead of real-device interactive QA
- **What went wrong:** Even after `tsc`, `vitest`, and `bake build` passed, real users immediately hit bugs that only appear during live interaction:
  - Raising the real OS soft keyboard covered the bottom composer / pushed the header off-screen.
  - Streaming multi-line Korean replies clipped the top half of line 1 on iOS.
  - Opening a live camera inside `<Modal>` froze after frame 1 on both iOS and Android.
  - Opening a 47.5 MB real thread caused a 36s Hermes freeze (pure-JS AES-GCM) and a 150 MB Android JVM OOM.
  - `<ScrollView>` inside an unconstrained bottom sheet (`Advanced` tab) collapsed to `height: 0`.
  - Nested `<Text>` inside `<Text>` forced mid-sentence line breaks on native.
- **Skill rule:** **Mandatory Live Device Interactive QA Matrix** before claiming done:
  1. Real cold-start → pair/login → kill app → cold-relaunch persistence check.
  2. Real keyboard raised on every screen/modal with a `TextInput` (screenshot verified: header pinned, full composer + submit button flush above keyboard, type text, dismiss).
  3. Real streaming / long dynamic content (multi-line CJK + inline formatting + code blocks) screenshot verified mid-stream and post-stream.
  4. Real camera / native host views running >3 seconds continuously (not frozen on frame 1).
  5. Every modal, bottom sheet, drawer, and secondary tab/panel opened and visually inspected on device/simulator.

### 2.5 Resisting third-party RN/Expo shims in core (Architecture Discipline)
- **Lesson codified in `AGENTS.md`:** Never add third-party RN/Expo library shims (`expo-camera`, `react-native-keyboard-controller`, `react-native-reanimated`, `@gorhom/bottom-sheet`, `@legendapp/list`, `react-native-mmkv`) into `@bake-native/core`, `@bake-native/react`, or `@bake-native/octane`.
- Instead, map RN/Expo libraries cleanly onto **vendor-neutral BakeNative capabilities**:
  - `react-native-keyboard-controller` → first-party `Keyboard`, `KeyboardAvoidingView`, `KeyboardStickyView`, `useKeyboardState`
  - `react-native-reanimated` → CSS `@keyframes` / `transition` (declarative) + `ViewRef.setTransform`/`setOpacity` (60/120fps gesture/frame-loop)
  - `expo-camera` / `react-native-webview` → generic native views (`BakeCameraView`, `BakeWebView`)
  - `react-native-mmkv` → built-in persistent sync `Storage` / registry `KvStorage`
  - `react-native-unistyles` → Tailwind CSS v4 + `StyleSheet.create`

---

## 3. Axis 2 — BakeNative Core Gaps Exposed by `codex-relay`

### 3.1 Fixed & Landed in Core During This Port

| # | Symptom in `codex-relay` | Root Cause in BakeNative Core | Fix Landed |
| --- | --- | --- | --- |
| 1 | Controlled `TextInput` snapped back to `""`; `Switch` got event object | Signal Engine `components.js` passed raw RN props (`onChangeText`, `onValueChange`) instead of mapping `onInput`/`onChange` | `1fd5f6741` |
| 2 | `<Pressable>` centered child text & shrank inline | `<button>` UA defaults (`textAlign: center`, inline display) leaked onto `<Pressable>` | `207827c2` |
| 3 | Camera froze on frame 1 (iOS & Android) | iOS `<Modal>` hoist triggered `didMoveToWindow(nil)` killing `AVCaptureSession`; Android recreated `Surface` & blocked `ImageReader` on UI thread | `93caba65`, `1c975421` |
| 4 | 36s Hermes freeze + JSON truncation on large encrypted threads | Pure-JS `@noble/ciphers` AES-GCM on Hermes + 12 KB sync `invokeModule` `out_buf` limit | Unbounded off-main-thread native `Crypto.aesGcmEncryptAsync`/`DecryptAsync` (`CryptoKit` / JCA) (`1c975421`, `5957babf`) |
| 5 | Pairing lost after cold app relaunch | `Storage` only exposed async APIs; `codex-relay` needed sync bootstrap read | Native `Storage.getItemSync`/`setItemSync`/`removeItemSync` (`1c975421`) |
| 6 | Keyboard covered composer or pushed Header off-screen | Only basic auto-pan existed; no frame-sync keyboard state or manual avoidance mode | First-party `Keyboard`, `KeyboardAvoidingView`, `KeyboardStickyView`, `useKeyboardState` + Android `WindowInsetsAnimation` (incl. Modal Dialogs) + iOS 60fps driver + `.interactive` scroll dismiss (`52ad85f4`, `18519d6b`) |
| 7 | Streaming cut off mid-sentence on Korean/CJK text | `TextDecoderPolyfill.decode()` ignored `{ stream: true }` → `U+FFFD` broke `JSON.parse`; Android OkHttp gzip-buffered SSE & split surrogate pairs; Android `onDispatchHostEvent` skipped `onAfterNativeMutation()`; GPUI killed streams at 60s & used `from_utf8_lossy` | `fd87169a` |
| 8 | Top half of line 1 clipped horizontally during iOS streaming | `BakeText` started single-line (`hasAppliedLineHeight = false`), then `applyText` fast-path & `applyFrame` never upgraded to multi-line `NSParagraphStyle`, so `effectiveDrawTextRect` applied single-line centering delta (`-11pt`) to a 2-line box | `fd87169a` (`BakeViews.swift` + `TextParityTests`) |
| 9 | `TextInput`/`Modal` desktop Enter/Escape shortcuts missing | `onKeyDown` wasn't wired on `TextInput` / `Modal` | `b1df606b` |

### 3.2 Remaining Core Gaps (Prioritized Roadmap for Effortless RN Migration)

| Priority | Core Capability | Why RN Apps Need It | Current Workaround in `codex-relay` |
| :---: | --- | --- | --- |
| **P0** | **Nested inline `<Text>` rich spans** (`<Text>normal <Text bold>bold</Text></Text>`) | Markdown, links, mentions, mixed-weight copy break mid-sentence when child `<Text>` renders as a separate flex box on native | Needs `bake-core` inline text runs + `NSAttributedString` (iOS) / `SpannableStringBuilder` (Android) / GPUI rich runs |
| **P0** | **`ScrollView` imperative `scrollTo` / `scrollToEnd` & `TextInput` multiline auto-grow** | Chat auto-scroll on streaming tokens, "scroll to bottom" FAB, growing chat composer | No auto-scroll on `MessageTimeline`; fixed composer height |
| **P1** | **First-party `<CameraView>` & `<WebView>` JS components** | Eliminates magic `customTypeId = 201 / 202` and duplicated web `getUserMedia`/`<iframe>` boilerplate | App wraps `<CustomView customTypeId={201/202}>` + web branch |
| **P1** | **Unified first-party `Storage` JS API** | Eliminates 4-way `KvStorage → Storage.*Sync → localStorage → Map` fallback in every app | Duplicated in 4 files in `codex-relay` |
| **P1** | **Desktop GPUI (`host.rs`) module parity** | `Crypto`, `Storage.*Sync`, `Keyboard`, `WebView` exist on iOS/Android but not GPUI yet | Falls back to JS crypto & memory storage on macOS/Windows |
| **P1** | **Android large-response HTTP/Crypto memory streaming** | 47.5 MB encrypted thread causes 150 MB JVM OOM in `fetchStart` + decrypt copies | Fails on huge threads on low-RAM Android devices |
| **P1** | **Unconstrained `<ScrollView>` inside auto-sized flex sheets** | `<ScrollView style={{ maxHeight: 380 }}>` inside bottom sheets collapsed to `height: 0` | Replaced with `<View>` in `ChatModelPickerSheet` |
| **P2** | **First-party `Haptics` root JS API, `WebSocket`, `Notifications` / `MediaPicker` registry modules** | Detent haptics on `PowerTrack`, live bidirectional SSH PTY, push notifications, photo attachments | Haptics unused; SSH is fixture; no photo picker/push |

---

## 4. Seed Blueprint: Future `rn-migration` Skill & Continuous Eval Rubric

When turning this retrospective into `.agents/skills/rn-migration/SKILL.md`, enforce these **7 mandatory gates** and score every migration run against the rubric below:

### 4.1 The 7-Gate RN → BakeNative Migration Workflow
1. **Gate 0 — Source Inventory & Golden Capture**: Run the original RN/Expo app first. Inventory every screen, modal/sheet, drawer, tab, animation (`reanimated`), and native dependency. Capture golden PNGs of every state.
2. **Gate 1 — Core Gap Triage (Decoupling Rule)**: Classify each RN/Expo dependency into: (a) existing BakeNative primitive/CSS, (b) vendor-neutral core capability to add first, or (c) registry module. Never shim third-party RN/Expo package names in core.
3. **Gate 2 — Verbatim Business Logic Port**: Copy API clients, E2EE/auth, state reducers, parsers, and option resolvers verbatim; adapt only platform edges. Zero fake/demo fallbacks in production paths.
4. **Gate 3 — UI & CSS Animation Port**: Author UI with explicit `@bake-native/react` (or `@bake-native/octane`) + Tailwind/CSS `@keyframes`/`transition` (and `ViewRef` only for 1:1 gesture drags). Maintain `0` `css.webOnly` overrides.
5. **Gate 4 — Multi-Target Build & Unit Tests**: Pass `tsc --noEmit`, `vitest`, `bake build` across targets (including `bake-css-lint`), and native unit/XCTests.
6. **Gate 5 — Live Backend + Real Device Interactive QA**: Verify live against the real backend on physical/simulator iOS & Android:
   - Cold relaunch persistence
   - Real OS keyboard raised on every input (header pinned, composer flush, type, dismiss)
   - Real-time streaming (multi-line CJK + inline markdown, zero clipping, zero cutoff)
   - Real native views (camera >3s continuous stream, webview)
7. **Gate 6 — Full-Surface Visual Regression**: Capture and visually inspect *every* screen, *every* detail modal/sheet, and *every* secondary panel/tab side-by-side against Gate 0 goldens. Fix every discrepancy before handoff.

### 4.2 Continuous Migration-Readiness Eval Rubric (100 pts)

| Criterion | Weight | Pass Requirement |
| --- | :---: | --- |
| **Zero-shim core decoupling** | 15 | 0 third-party RN/Expo shims in core; 0 `css.webOnly` hacks in app |
| **Protocol & business-logic fidelity** | 20 | 100% of upstream wire routes, SSE events, dynamic model/effort options, and persistence work against the live server without demo fallbacks |
| **Full-surface visual regression** | 20 | Every screen, detail modal/sheet, drawer, and preview tab matches upstream golden (layout, typography, colors, ultra/active states) |
| **Animation fidelity (CSS / `ViewRef`)** | 10 | Every source `reanimated` transition/loop accounted for via CSS `@keyframes`/`transition` or `ViewRef` |
| **Real-device keyboard & input QA** | 15 | Verified with raised OS keyboard on iOS & Android (pinned header, flush composer, typing, dismiss, modal inputs) |
| **Real-device streaming & media QA** | 10 | Live multi-line CJK streaming (no cutoff, no line clipping) + live camera/webview (>3s steady frames) |
| **One-shot core readiness (delta)** | 10 | Number of core engine bugs/missing primitives discovered during port (track trend toward 0 over time) |
