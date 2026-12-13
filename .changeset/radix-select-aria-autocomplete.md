---
"@bake-native/react": patch
---

A Radix Select (shadcn/ui Select) now builds for iOS, Android, macOS and Windows. Its trigger no longer carries `aria-autocomplete="none"`, the ARIA default that native targets do not read, which `bake build` rejected.
