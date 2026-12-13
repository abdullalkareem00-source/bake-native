---
"@bake-native/core": patch
---

Elevate open top-layer overlays (popovers/dialogs) above all author `z-index` values in `bake-core` `apply_tree` (fixing invisible Popover/DropdownMenu behind `z-40` panels on Android/iOS with zero C ABI change), and preserve non-zero `baseTxPx`/`baseTyPx` in Android `BakeStickyHelper.applyBaseTransform` when `setSticky` follows for `position: fixed` elements (fixing centered `Dialog` `-translate-x-1/2 -translate-y-1/2` on Android).
