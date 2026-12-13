---
'@bake-native/core': patch
---

iOS: the UIKit host reports its font's metrics to the core (`bake_host.font_metrics`, from CoreText, each metric rounded to a device pixel as Chromium rounds it), so inline text sits on its block's strut and inline boxes are their content area, as in Chromium. For example, a 12px `<span>` in a 16px block of Bake Parity Sans is 17px tall, 5px down a 24px line.
