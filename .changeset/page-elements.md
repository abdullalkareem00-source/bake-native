---
"@bake-native/core": patch
---

`document.documentElement` and `document.body` work on native targets for what styles the page: `className`, `classList`, `id`, attributes and the inline `style` (`document.body.style.overflow = 'hidden'`, `document.documentElement.classList.add('dark')`). Selectors see their classes and attributes, their styles cascade, and `overflow: hidden` (or `clip`) on html, or on body when html's is `visible`, stops the user from scrolling the page, as in Chromium: a modal's scroll lock (Radix's RemoveScroll) works unchanged. Programmatic scrolls still move the page. iOS and macOS take the lock in this release; Android and Windows follow.
