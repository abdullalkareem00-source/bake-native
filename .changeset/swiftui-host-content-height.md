---
'@bake-native/core': patch
---

iOS: a SwiftUI `<Host>` with no CSS height is as tall as its content, as the web's Host is. The host view measured its content only with `matchContents`, so a plain `<Host style={{ padding: 16 }}>` was 0 tall. SwiftUI then centred the content on that line, under the navigation bar, and no touch reached it (the Brownfield Universal UI screen).
