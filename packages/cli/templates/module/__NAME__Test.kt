@file:OptIn(com.bakenative.BakeNativeTestingApi::class)

package __PACKAGE__

import com.bakenative.modules.BakeNativeModuleError
import com.bakenative.modules.invoke
import com.bakenative.modules.invokeAsync
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** Members run without a JS runtime through `invoke` / `invokeAsync`, with the conversions and errors JS gets. */
class __NAME__Test {
    @Test fun hello() {
        assertEquals("Hello, Ada", __NAME__Module().invoke("hello", "Ada"))
    }

    @Test fun wrongArgumentType() {
        val e = assertThrows(BakeNativeModuleError::class.java) { __NAME__Module().invoke("hello", 42.0) }
        assertEquals("E_ARGUMENT", e.code)
    }

    @Test fun later() {
        assertEquals("done", __NAME__Module().invokeAsync("later", 5.0, "done"))
    }
}
