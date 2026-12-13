---
"@bake-native/react": patch
---

React on native targets: Radix Presence (Dialog, Sheet, Alert Dialog, Popover, Tooltip, Hover Card) listens for `animationend` only, the one animation event native cores deliver, instead of failing on `animationstart` / `animationcancel`. The animation a state starts with is read when the state changes, and an exit animation taken away ends the wait on the next frame. shadcn/ui's Dialog, Popover and Tooltip now open and dismiss on the desktop host, with their exit animations.
