---
'@bake-native/core': patch
---

`bake_doc_layout_dump_json` now writes `node_ptr`, `text_node_ptr` and `host_id` as signed 64-bit integers with the pointer's bits. On Android 17, heap pointers carry a tag in the top byte (`0xb4…`). As unsigned numbers they were beyond `Long.MAX_VALUE`, so `JSONObject.optLong` read them back as garbage, and the Android host crashed with SIGSEGV in `nativeViewForNode` whenever it dumped its layout. That includes every parity5 cell.
