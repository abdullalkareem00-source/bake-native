---
"@bake-native/core": patch
---

The official registry has a `secure-storage` module (`native.SecureStorage`): strings in the Keychain (iOS, macOS), under an AndroidKeyStore AES-GCM key (Android) or in Credential Manager (Windows). With `format: 'expo-secure-store'` it reads and writes the entries expo-secure-store wrote on iOS and Android, so apps that move over keep their users' data. Add it with `bake add secure-storage`.
