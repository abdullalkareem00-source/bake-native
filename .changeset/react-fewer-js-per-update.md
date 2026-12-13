---
"@bake-native/react": patch
---

React updates on native targets do less JS work. An element whose only child is a string or a number has no separate fiber for its text, as in React DOM. An element whose props keep their values skips the prop conversion. A scroll of `List` notifies only the slots whose row changed. On the recycling coin List this is 9% fewer Hermes instructions per scroll step. The native views are the same. When an element's children switch between several children and one string, its text node is now replaced in one batch instead of updated, as React DOM sets `textContent`.
