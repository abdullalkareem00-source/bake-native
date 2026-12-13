---
"@bake-native/core": patch
---

On Android, each file in the on-device first-screen cache now carries its slot key in the header (bytes 72–79 of the `.baked` v4 header), as on iOS. A hit compares the key along with the committed width. A file written for another slot, for example one copied or renamed, or one from an earlier version without a key, is deleted and treated as a miss.
