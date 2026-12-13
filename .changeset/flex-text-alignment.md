---
'@bake-native/core': patch
---

The text of a flex container (`<span class="flex items-center justify-center">CN</span>`) is placed by its `justify-content` and `align-items`, as Chromium places its anonymous flex item. The core passes the hosts the text's own box as its insets. Before, the hosts drew it at the start of the content box: the shadcn Avatar fallback's initials sat at the left of their circle on iOS.
