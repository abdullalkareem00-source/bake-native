// __NAME__ on Android. Spec: __NAME__.native.ts next to this file; bake build generates
// __NAME__Spec and registers the module (.bake/native/android). A constructor that takes the
// view's Context gets it: `class __NAME__Module(private val context: Context)`.
//
// Threads: sync members run on the JS thread (post UI work to the main thread, never wait for it);
// suspend members run on a background thread (withContext(Dispatchers.Main) for UI work).
package __PACKAGE__

import com.bakenative.generated.__NAME__Spec

class __NAME__Module : __NAME__Spec() {
    override val version = "1.0"

    override fun hello(name: String): String = "Hello, $name"

    override suspend fun later(ms: Double, value: String): String {
        Thread.sleep(ms.toLong().coerceAtLeast(0))
        return value
    }
}
