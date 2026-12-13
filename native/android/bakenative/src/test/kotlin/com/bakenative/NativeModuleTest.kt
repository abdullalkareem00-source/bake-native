package com.bakenative

import android.os.Looper
import com.bakenative.modules.BakeNativeModuleError
import com.bakenative.modules.ModuleDefinition
import com.bakenative.modules.NativeModule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.concurrent.TimeUnit

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NativeModuleTest {
    private class GreetingModule(private val user: suspend (String) -> String) : NativeModule() {
        override fun definition() = ModuleDefinition {
            Name("Greeting")
            Function("hello") { "Hello from Android" }
            Function("repeat") { text: String, count: Int -> text.repeat(count) }
            Function("totals") { scores: Map<String, List<Long?>> ->
                scores.mapValues { (_, points) -> points.filterNotNull().sum() }
            }
            AsyncFunction("fetchUser") { id: String -> user(id) }
        }
    }

    @Test
    fun rootDispatchesTypedMembersAndSettlesRejectedPromises() {
        BakeNativeRootView.skipNativeInitForTest = true
        val root = try {
            BakeNativeRootView(RuntimeEnvironment.getApplication())
        } finally {
            BakeNativeRootView.skipNativeInitForTest = false
        }
        try {
            root.registerModule(GreetingModule { id ->
                if (id == "unknown") throw BakeNativeModuleError("E_MISSING", id)
                "user-$id"
            })
            val host = root.host
            assertEquals("Hello from Android", host.invokeModule("Greeting", "hello"))
            assertEquals("haha", host.invokeModule("Greeting", "repeat", listOf("ha", 2.0)))
            val scores = mapOf("monthly" to listOf(5.0, null, 7.0))
            assertEquals(mapOf("monthly" to 12L), host.invokeModule("Greeting", "totals", listOf(scores)))
            val invalid = mapOf("monthly" to listOf(2.5))
            val failure = host.invokeModuleWithReqId(0, "Greeting", "totals", listOf(invalid))
            assertEquals(-1, failure[0])
            assertTrue(failure[1].toString().startsWith("E_ARGUMENT"))
            for (args in listOf(listOf("ha"), listOf("ha", 1.5), listOf("ha", 2.0, true))) {
                assertEquals(-1, host.invokeModuleWithReqId(0, "Greeting", "repeat", args)[0])
            }

            val results = mutableMapOf<Long, Pair<Boolean, Any?>>()
            host.onSettlePromise = { id, ok, value -> results[id] = ok to value }
            listOf("42", "unknown", 3.0).forEachIndexed { index, id ->
                assertEquals(2, host.invokeModuleWithReqId(index, "Greeting", "fetchUser", listOf(id))[0])
            }
            val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(3)
            while (results.size < 3 && System.nanoTime() < deadline) {
                shadowOf(Looper.getMainLooper()).idle()
                Thread.yield()
            }
            assertEquals(true to "user-42", results[0L])
            assertEquals(false to "E_MISSING: unknown", results[1L])
            assertEquals(false, results[2L]?.first)
            assertTrue(results[2L]?.second.toString().startsWith("E_ARGUMENT"))
        } finally {
            root.destroy()
        }
    }

    @Test
    fun missingNamesAndDuplicateBindingsFailAtDefinition() {
        assertThrows(IllegalArgumentException::class.java) { ModuleDefinition {} }
        assertThrows(IllegalArgumentException::class.java) { ModuleDefinition { Name("greeting") } }
        for (reserved in listOf("then", "toJSON", "onChange")) {
            assertThrows(IllegalArgumentException::class.java) {
                ModuleDefinition {
                    Name("Greeting")
                    Function(reserved) { "inaccessible" }
                }
            }
        }
        assertThrows(IllegalArgumentException::class.java) {
            ModuleDefinition {
                Name("Greeting")
                Function("hello") { "first" }
                AsyncFunction("hello") { "second" }
            }
        }
    }
}
