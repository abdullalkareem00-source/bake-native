---
'@bake-native/core': patch
---

Align GPUI text vertical baselines to Blink's device-pixel baseline (`half_leading_above` + rounded ascent/descent, avoiding macOS GPUI's inverted vertical subpixel glyph shift), paint Tailwind `ring-*` (`border_is_ring`) outside the border box with spread radii, eliminate the transparent-black inner-corner halo on border-only GPUI quads, clip aligned child corners inside rounded `overflow: hidden` ancestors, snap sub-device-pixel positive borders up to 1 device pixel in `bake-core`, and classify text-run leaf elements as `role: "text"` in `layout_dump_json`.
