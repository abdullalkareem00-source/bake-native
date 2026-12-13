---
"@bake-native/core": patch
---

A press on a `<label>` now activates its control on native targets, as in the browser. The control is the element the label's `for` (`htmlFor`) names, or else the first control inside the label. A checkbox, switch or radio is checked, a text field or select takes focus, and a button is clicked (Radix' Switch, Checkbox and RadioGroup items are buttons). `for` and `htmlFor` on `<label>` are no longer build errors.
