---
"@bake-native/core": patch
---

A scroll container's `scroll` listener runs once per turn with the newest offset, however many scroll frames the host sent while JS was busy (Chromium fires `scroll` once per frame), so a fast fling no longer queues one JS run per frame behind a slow handler.
