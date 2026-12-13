---
"@bake-native/core": patch
---

Scrolling a list does less work for its text. On iOS, a text bitmap is drawn straight into the memory its view shows instead of being recorded and drawn again (on an iPhone 12, a list scrolled at 24,000 pt/s uses 13% less CPU time and 8 MB less memory, with the same pixels), views that show the same small content (a row's initial, a badge, an icon glyph) share one bitmap drawn once, within a 256 KiB budget, and truncated text is shaped once instead of twice. On iOS and macOS, finding where a text may break reuses the system's break iterator instead of building one for every text. On every platform, a text whose lines are never broken no longer runs the system's line breaker.
