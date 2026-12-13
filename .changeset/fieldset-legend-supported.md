---
'@bake-native/core': minor
'@bake-native/react': patch
---

`<fieldset>` and `<legend>` build for native targets: a fieldset is a group named by its first legend, laid out with its rendered legend as in Chromium (see the support list for what fails closed). shadcn/ui's Field runs as the CLI writes it. `disabled`, `form` and `name` on a fieldset stay build errors: a disabled fieldset does not disable its controls on native targets, so set `disabled` on each control.
