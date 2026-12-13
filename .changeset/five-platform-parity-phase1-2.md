---
"@bake-native/core": minor
"@bake-native/react": minor
"@bake-native/octane": minor
---

Remove hidden `'react-native'` bundler auto-aliasing in favor of explicit unified `@bake-native/react` and `@bake-native/octane` root imports (with `tools/rn-doctor.ts` migration diagnostics), unify RN component styling and strict fail-closed prop/a11y contracts, add strictly validated dynamic inline styles and `ref.addEventListener` support, expand native Radix adapters (`label`, `collection`, `roving-focus`), and fix `bake-core` accessibility (56 ARIA roles, `aria-labelledby`, `<label for>`) and layout parity (`ring-1` zero layout inset, CSS Grid `normal` track stretching, anonymous `#text` CSS isolation).
