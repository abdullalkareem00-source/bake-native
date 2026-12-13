---
'@bake-native/core': patch
---

Add native Windows UI Automation (UIA) COM provider bridge (`a11y_windows.rs`) to `bake-host-gpui` so Narrator, NVDA, and UIA clients can traverse the semantic accessibility tree, query properties/landmarks/heading levels/live regions, invoke control patterns (`Invoke`, `Toggle`, `ExpandCollapse`, `Selection`, `SelectionItem`, `RangeValue`, `Value`, `SetFocus`), and receive focus, property-change, live-region, and structure-change events; also add `Slider`/`Select` handling and immediate loop wake-up to `a11y_perform_action`.
