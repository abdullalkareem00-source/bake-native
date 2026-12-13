---
"@bake-native/react": patch
---

React compares a view's props with its previous ones once per update instead of in three separate walks. Moving 100 views by `style.transform` from state on every frame takes about 15% fewer JS instructions per frame. A style update is also no longer skipped when the previous style had a key set to `undefined` and the next style has another key in its place.
