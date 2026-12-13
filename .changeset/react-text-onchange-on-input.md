---
"@bake-native/react": patch
---

On native targets, `onChange` of a text `<input>`, a `<textarea>` and a range or date-like `<input>` now runs on every edit, as in React DOM, instead of only when the field commits (Return or leaving it). A checkbox, a radio and a `<select>` keep `change`. With both `onInput` and `onChange` on one field, each edit runs `onInput`, then `onChange`. Return in a field still runs its `onSubmit`.
