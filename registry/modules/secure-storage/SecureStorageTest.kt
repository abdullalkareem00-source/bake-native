@file:OptIn(com.bakenative.BakeNativeTestingApi::class)

package bakenative.app.securestorage

import com.bakenative.modules.BakeNativeModuleError
import com.bakenative.modules.invoke
import com.bakenative.modules.invokeAsync
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * SecureStorage.kt's members as JS calls them (`invoke` / `invokeAsync`), over in-memory preference
 * files and software AES keys standing in for SharedPreferences and AndroidKeyStore (neither runs
 * in a JVM test). The expo-secure-store tests write entries the way expo-secure-store's
 * AESEncryptor does (org.json's output, "\/" escapes included) and read them with the module.
 */
class SecureStorageTest {
    class MemoryFiles : SecureStorageModule.Files {
        val files = mutableMapOf<String, MutableMap<String, String>>()
        override fun get(file: String, key: String) = files[file]?.get(key)
        override fun edit(file: String, put: Map<String, String>, remove: Collection<String>) {
            val f = files.getOrPut(file) { mutableMapOf() }
            remove.forEach { f.remove(it) }
            f.putAll(put)
        }
    }

    class MemoryKeys : SecureStorageModule.Keys {
        val keys = mutableMapOf<String, SecretKey>()
        override fun get(alias: String) = keys[alias]
        override fun create(alias: String) = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also { keys[alias] = it }
    }

    private val files = MemoryFiles()
    private val keys = MemoryKeys()
    private val m = SecureStorageModule(null, files, keys)
    private val expo = mapOf("format" to "expo-secure-store")

    /** What expo-secure-store's AESEncryptor.createEncryptedItem stores (JSONObject.toString()). */
    private fun expoEnvelope(value: String, key: SecretKey, service: String, suffix: Boolean = true): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val ct = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        val gcm = cipher.parameters.getParameterSpec(GCMParameterSpec::class.java)
        val b64 = { b: ByteArray -> Base64.getEncoder().encodeToString(b).replace("/", "\\/") }
        val extra = if (suffix) ""","usesKeystoreSuffix":true,"keystoreAlias":"$service","requireAuthentication":false""" else ""
        return """{"ct":"${b64(ct)}","iv":"${b64(gcm.iv)}","tlen":${gcm.tLen},"scheme":"aes"$extra}"""
    }

    @Test fun setGetDelete() {
        assertNull(m.invokeAsync("getItem", "token"))
        m.invokeAsync("setItem", "token", "s3cr3t ✓")
        assertEquals("s3cr3t ✓", m.invokeAsync("getItem", "token"))
        assertEquals("s3cr3t ✓", m.invoke("getItemSync", "token"))
        m.invokeAsync("setItem", "token", "second")
        assertEquals("second", m.invoke("getItemSync", "token"))
        // Encrypted at rest, under the module's own file and alias.
        val stored = files.files["bakenative.secure-storage"]!!["bakenative.secure-storage-token"]!!
        assertTrue(stored, !stored.contains("second") && stored.contains("\"ct\""))
        assertNotNull(keys.keys["bakenative.secure-storage:bakenative.secure-storage"])
        m.invokeAsync("deleteItem", "token")
        assertNull(m.invoke("getItemSync", "token"))
        m.invokeAsync("deleteItem", "token")
    }

    @Test fun servicesAreSeparate() {
        m.invokeAsync("setItem", "k", "a", mapOf("service" to "one"))
        m.invokeAsync("setItem", "k", "b", mapOf("service" to "two"))
        assertEquals("a", m.invoke("getItemSync", "k", mapOf("service" to "one")))
        assertEquals("b", m.invoke("getItemSync", "k", mapOf("service" to "two")))
        assertNull(m.invoke("getItemSync", "k"))
    }

    @Test fun emptyKeyIsAnArgumentError() {
        val e = assertThrows(BakeNativeModuleError::class.java) { m.invoke("getItemSync", "") }
        assertEquals("E_ARGUMENT", e.code)
    }

    @Test fun anEntryWhoseKeyIsGoneReadsAsNullAndStays() {
        m.invokeAsync("setItem", "token", "v")
        keys.keys.clear()  // restored from a backup: the keystore key is not
        assertNull(m.invoke("getItemSync", "token"))
        assertNotNull(files.files["bakenative.secure-storage"]!!["bakenative.secure-storage-token"])
    }

    // expo-secure-store compatibility

    @Test fun readsWhatExpoSecureStoreWrote() {
        // The current layout: "<keychainService>-<key>", alias "AES/GCM/NoPadding:<service>:keystoreUnauthenticated".
        val key = keys.create("AES/GCM/NoPadding:key_v1:keystoreUnauthenticated")
        files.edit("SecureStore", mapOf("key_v1-session" to expoEnvelope("from-expo", key, "key_v1")), emptyList())
        assertEquals("from-expo", m.invokeAsync("getItem", "session", expo))
        assertEquals("from-expo", m.invoke("getItemSync", "session", expo))
        // A custom keychainService.
        val own = keys.create("AES/GCM/NoPadding:auth:keystoreUnauthenticated")
        files.edit("SecureStore", mapOf("auth-refresh" to expoEnvelope("own-service", own, "auth")), emptyList())
        assertEquals("own-service", m.invoke("getItemSync", "refresh", mapOf("format" to "expo-secure-store", "service" to "auth")))
        // The module's own layout does not see expo's entries.
        assertNull(m.invoke("getItemSync", "session"))
    }

    @Test fun readsOlderExpoSecureStoreEntries() {
        // Before keychainService prefixes and keystore suffixes: the bare key, the alias without a suffix.
        val key = keys.create("AES/GCM/NoPadding:key_v1")
        files.edit("SecureStore", mapOf("legacy" to expoEnvelope("from-old-expo", key, "key_v1", suffix = false)), emptyList())
        assertEquals("from-old-expo", m.invoke("getItemSync", "legacy", expo))
    }

    @Test fun skipsEntriesThatNeedAuthenticationOrTheHybridScheme() {
        val key = keys.create("AES/GCM/NoPadding:key_v1:keystoreAuthenticated")
        val auth = expoEnvelope("secret", key, "key_v1").replace("\"requireAuthentication\":false", "\"requireAuthentication\":true")
        files.edit("SecureStore", mapOf("key_v1-bio" to auth, "key_v1-old" to """{"ct":"AA==","iv":"AA==","tlen":128,"scheme":"hybrid","esk":"AA=="}"""), emptyList())
        assertNull(m.invoke("getItemSync", "bio", expo))
        assertNull(m.invoke("getItemSync", "old", expo))
    }

    @Test fun writesWhatExpoSecureStoreReads() {
        files.edit("SecureStore", mapOf("session" to "{}"), emptyList())  // an old bare-key entry
        m.invokeAsync("setItem", "session", "new", expo)
        val stored = files.files["SecureStore"]!!
        assertNull("the bare-key entry goes, as expo-secure-store removes it", stored["session"])
        val envelope = SecureStorageModule.Json.read(stored["key_v1-session"]!!)
        assertEquals("aes", envelope["scheme"])
        assertEquals(true, envelope["usesKeystoreSuffix"])
        assertEquals("key_v1", envelope["keystoreAlias"])
        assertEquals(false, envelope["requireAuthentication"])
        // Decrypt it as expo-secure-store's AESEncryptor.decryptItem does.
        val secret = keys.keys["AES/GCM/NoPadding:key_v1:keystoreUnauthenticated"]!!
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secret, GCMParameterSpec((envelope["tlen"] as Number).toInt(), Base64.getDecoder().decode(envelope["iv"] as String)))
        assertEquals("new", String(cipher.doFinal(Base64.getDecoder().decode(envelope["ct"] as String)), Charsets.UTF_8))
        m.invokeAsync("deleteItem", "session", expo)
        assertTrue(stored.isEmpty())
    }

    @Test fun jsonRoundTrip() {
        val o = mapOf("a" to "x\"y\\z/", "n" to 128L, "t" to true, "f" to false, "z" to null)
        assertEquals(o, SecureStorageModule.Json.read(SecureStorageModule.Json.write(o)))
        assertEquals(mapOf("ct" to "a/b"), SecureStorageModule.Json.read("""{ "ct" : "a\/b" }"""))
    }
}
