---
"@bake-native/react": minor
---

Native targets now stand in for `@radix-ui/react-avatar`, `@radix-ui/react-checkbox`, `@radix-ui/react-switch` and `@radix-ui/react-radio-group`, so the shadcn/ui Avatar, Checkbox, Switch and Radio Group files run unmodified from the CLI. Avatar's `<img>` reports its own load and error to choose between image and fallback. The checkable controls render the `<button>` with `role`, `aria-checked` (`"mixed"` for an indeterminate checkbox), `aria-required` and `data-state`, without the hidden form input Radix adds on the web; the form-only props `name`, `form` and a checkbox's or switch's `value` throw on native targets instead of being dropped.
