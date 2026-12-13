---
'@bake-native/core': minor
---

Native targets match `:has()` as Chromium does: descendant, `>`, `+` and `~` relative selectors, inside `:not()` / `:is()` and with the specificity of the most specific argument. A nested `:has()` or a pseudo-element inside it drops the rule, and `:has()` on html / body / `:root` / `#root` is still the `css-pseudo-never` lint. Changing a class, attribute or state now also restyles the elements a selector reaches through it: descendants (`.open .x`, Tailwind `group-*`), following siblings, and the `:has()` subjects above it. Before, those elements kept their old style until something else restyled them.
