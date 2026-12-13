---
"@bake-native/core": patch
---

Native modules behave the same on every host: a record's absent optional field comes back absent (undefined in JS) from the Rust and Android hosts too, not as null, and a web module's own errors carry the `<Module>.<member>:` label the native hosts give them. The web glue hands a record's null optional field to the implementation as absent, as the hosts do.
