---
'@bake-native/core': patch
---

Expand the macOS `NSAccessibility` bridge (`a11y_macos.rs`) in `bake-host-gpui` with full W3C Core-AAM role and subrole coverage (`AXHeading` with heading level value, `AXSearchField`, `AXSwitch`, `AXTabButton`/`AXTabPanel`, `AXToggle`, `AXToolbar`, `AXIncrementor`, `AXLevelIndicator`, `AXSplitter`, landmarks, and live-region subroles), `accessibilityIdentifier` (`test_id`), range min/max/value/valueDescription, `accessibilityPerformShowMenu`, `accessibilityPerformIncrement`/`Decrement`, `setAccessibilityValue:` for searchboxes/sliders/comboboxes, and live `NSAccessibility` unit and document-mutation tests.
