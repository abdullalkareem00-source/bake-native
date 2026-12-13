---
"@bake-native/core": minor
---

Strict AOT is now the default. `bake build` fails before it writes a target, and `bake aot` exits 1, when a template leaves the AOT fast path (rules 1–6). Each error names the file, line, column, rule and rule number. It also says how to fix the site and how to allow it (`// bake-allow <rule> -- <reason>`), and the summary says how to turn strict AOT off. Strict AOT turns off only when you say so: `--no-strict-aot`, or `"bakenative": { "strictAot": false }` in `package.json` (the command-line flag wins). Findings are then warnings and the report ends with `strict AOT is off (…)`. `--no-aot-check` now also needs that opt-out. `--strict-aot` stays and overrides `"strictAot": false`. The `--json` report adds `aot.off`, `aot.optOut` and `ruleNumber` on each finding.
