---
'@bake-native/core': patch
---

iOS: VoiceOver's escape (the two-finger scrub) is a close request, as Escape is, so it closes an open Radix dialog, popover or menu; a dialog (`role="dialog"` / `alertdialog`) is an accessibility group VoiceOver names as it enters it; `BakeNativeMetrics.firstCommitShift` reports how far adopting the baked first screen moved a view (DEBUG builds).
