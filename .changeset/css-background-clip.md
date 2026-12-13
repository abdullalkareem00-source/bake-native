---
"@bake-native/core": minor
---

`background-clip: border-box | padding-box` works on every native target (shadcn/ui's `bg-clip-padding`). With `padding-box` the background colour and gradient stop at the inner edge of the border, with each inner corner radius the outer radius less the border (at least 0), so a translucent or transparent border shows what is behind the element as it does in Chromium. `content-box` and `text` stay a build error (`css-background-clip`).
