---
"@bake-native/react": patch
---

On native, a `List` row mounted for another item now takes over the previous row's views where that is safe, instead of creating every view again. Row components still start again for each item, so state, effects and refs never reach the next item. Images, form controls, `<details>`, `<dialog>`, popovers and their buttons, media and native views, and any element that had a ref or was an event target, are created again as before. Set `recycleViews={false}` to create every view again.
