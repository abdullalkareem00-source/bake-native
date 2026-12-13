---
'@bake-native/core': minor
---

Native hosts can read the accessibility tree the core gives assistive technology: `bake_doc_a11y_json` (bake_core.h) returns it as JSON, `{"root": {role, name, description, value, testId, level, rect, states, range, children}}`, freed with `bake_core_string_free`. The iOS brownfield example's E2E hooks use it to check a modal dialog's name, description and focus.
