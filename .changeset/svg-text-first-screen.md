---
"@bake-native/core": patch
---

Reject a native React first screen that relies entirely on SVG text for visible content. SVG glyph support varies by host. Convert lettering to filled paths or include a visible shape or regular text label alongside it.
