---
"@bake-native/core": patch
"@bake-native/react": patch
---

Fixes macOS GPUI and iOS UIKit parity across the 50 shadcn/ui components:
- GPUI (`bake-host-gpui`) pre-blends foreground content inside `opacity < 1` stacking contexts over known solid backdrops instead of double-blending against already-faded group backgrounds (fixing disabled primary button text contrast and ink parity).
- `bake-core` encodes spread-only `box-shadow` rings (`border_is_ring`) in `AppliedVisual::border_curve` bit 1 (zero C ABI change) and UIKit (`BakeViews`) renders them outside the element's border box without clipping by `overflow: hidden`.
- `bake-core` lays out flex-row `<table>` grids (`tr { display: flex }`) via Taffy flexbox while preserving `<thead>`/`<tbody>` non-margin-collapsing row groups, and `@bake-native/react`'s `react-day-picker` adapter emits semantic `<table>`/`<thead>`/`<tbody>`/`<tr>`/`<th>`/`<td>` matching v10.
- `@radix-ui/react-scroll-area` enables `overflowY: 'scroll'` on render 1 so `.baked` frame 0 creates `VIEW_KIND_SCROLL` directly (`viewsCreatedOnAdopt == 0`).
