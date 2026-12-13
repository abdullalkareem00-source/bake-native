---
'@bake-native/core': patch
---

A `<fieldset>` is a `group` in the accessibility tree, named by its first `<legend>` child as in Chromium (`aria-label` and `aria-labelledby` still win; a hidden legend names nothing). A legend that arrives, changes its text, hides or leaves renames its fieldset at the next commit.
