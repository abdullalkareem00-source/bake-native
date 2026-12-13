---
"@bake-native/core": minor
---

Android and Windows Hermes now have `Intl`, with the surface iOS and macOS have: `Intl.DateTimeFormat`, `Intl.NumberFormat` (with `formatToParts`), `Intl.Collator`, `Intl.getCanonicalLocales`, and the locale options of `toLocaleString`, `toLocaleDateString`, `toLocaleTimeString` and `localeCompare`. They format through the system's ICU (`android.icu` on Android, `icu.dll` on Windows) and add no ICU data to the app. Code such as `date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })` now builds and runs on every target.

Breaking: `bake build` now rejects the Intl members Hermes does not have on every native target, iOS and macOS included: `Intl.PluralRules`, `Intl.RelativeTimeFormat`, `Intl.ListFormat`, `Intl.DisplayNames`, `Intl.Segmenter`, `Intl.Locale`, `Intl.DurationFormat` and `Intl.supportedValuesOf` (`intl-unsupported`). Before, iOS and macOS bundles built with them and failed at run time. Each error names what to use instead. A guarded read such as `typeof Intl.PluralRules !== 'undefined'` is still allowed. The first render on a native target also refuses `localeCompare`, `toLocaleUpperCase` and `toLocaleLowerCase`, as it already refuses `Intl` and `toLocale*String`: sort or map case in an effect, or use a code point comparison and `toUpperCase` / `toLowerCase`.
