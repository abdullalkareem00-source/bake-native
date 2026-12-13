---
"@bake-native/core": patch
---

The official registry has a `kv-storage` module (`native.KvStorage`), a replacement for react-native-mmkv: a synchronous key/value store of strings that persists across restarts (`getString`, `set`, `delete`, `contains`, `getAllKeys`, `clearAll`), in named stores (`createKvStorage({ id })`). It keeps its values in `UserDefaults` (iOS, macOS), `SharedPreferences` (Android), a JSON file in the app data folder (Windows) and `localStorage` (web). Wrong argument types throw `E_ARGUMENT`; nothing is coerced. Add it with `bake add kv-storage`.
