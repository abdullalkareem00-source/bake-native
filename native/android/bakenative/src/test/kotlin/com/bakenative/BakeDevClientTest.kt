package com.bakenative

import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.DataInputStream
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/** The dev control protocol (v1) as the Android host speaks it, against a TCP server in the test. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class BakeDevClientTest {
    private val server = ServerSocket(0, 1, InetAddress.getLoopbackAddress()).apply { soTimeout = 10_000 }
    private val frames = LinkedBlockingQueue<BakeDevFrame>()
    private var client: BakeDevClient? = null

    @After
    fun tearDown() {
        client?.close()
        server.close()
    }

    private fun connect(build: Long): BakeDevClient =
        BakeDevClient("127.0.0.1", server.localPort, build) { frames.put(it) }.also { client = it }

    private fun Socket.readHeader(): JSONObject {
        soTimeout = 10_000
        val (header, payload) = BakeDevProtocol.read(DataInputStream(getInputStream()))
        assertEquals(0, payload.size)
        return header
    }

    private fun Socket.send(header: JSONObject, payload: ByteArray = ByteArray(0)) {
        getOutputStream().write(BakeDevProtocol.encode(header, payload))
        getOutputStream().flush()
    }

    private fun nextFrame(): BakeDevFrame = frames.poll(10, TimeUnit.SECONDS) ?: error("no frame from the server")

    @Test
    fun aFrameIsALengthAHeaderAndItsPayload() {
        val bytes = BakeDevProtocol.encode(JSONObject().put("type", "css").put("seq", 7).put("key", "app.css"), "a{}".toByteArray())
        val headerLen = DataInputStream(ByteArrayInputStream(bytes)).readInt()
        val header = JSONObject(String(bytes, 4, headerLen, Charsets.UTF_8))
        assertEquals(3, header.getInt("len"))
        assertEquals(4 + headerLen + 3, bytes.size)
        assertEquals("a{}", String(bytes, 4 + headerLen, 3, Charsets.UTF_8))

        val (readHeader, payload) = BakeDevProtocol.read(ByteArrayInputStream(bytes))
        val css = BakeDevProtocol.parse(readHeader, payload) as BakeDevFrame.Css
        assertEquals(7L, css.seq)
        assertEquals("app.css", css.key)
        assertEquals("a{}", css.css)

        // No payload: no `len`, and a reader takes none.
        val hello = BakeDevProtocol.encode(BakeDevProtocol.hello(3))
        val (helloHeader, helloPayload) = BakeDevProtocol.read(ByteArrayInputStream(hello))
        assertFalse(helloHeader.has("len"))
        assertEquals(0, helloPayload.size)
        assertEquals("android", helloHeader.getString("platform"))
        assertEquals(1, helloHeader.getInt("protocol"))
        assertEquals(3, helloHeader.getInt("build"))
    }

    @Test
    fun aStreamThatIsNotTheProtocolEndsTheRead() {
        for (bytes in listOf(
            byteArrayOf(0, 0, 0, 0),
            byteArrayOf(0x7f, 0, 0, 0),
            byteArrayOf(0, 0, 0, 2) + "no".toByteArray(),
            BakeDevProtocol.encode(JSONObject().put("type", "css").put("len", -1)),
            BakeDevProtocol.encode(JSONObject().put("type", "css").put("len", 9)),
        )) {
            try {
                BakeDevProtocol.read(ByteArrayInputStream(bytes))
                fail("read a frame from ${bytes.toList()}")
            } catch (_: IOException) {
            }
        }
    }

    @Test
    fun serverFramesAreParsedAndOthersRefused() {
        val js = BakeDevProtocol.parse(
            JSONObject("""{"type":"js","seq":4294967295,"modules":["src/App.tsx","src/label.ts"],"len":2}"""),
            byteArrayOf(1, 2),
        ) as BakeDevFrame.Js
        assertEquals(4294967295L, js.seq)
        assertEquals(listOf("src/App.tsx", "src/label.ts"), js.modules)
        assertArrayEquals(byteArrayOf(1, 2), js.bytes)

        val reload = BakeDevProtocol.parse(JSONObject("""{"type":"reload","seq":2,"build":5,"dir":"/data/local/tmp/5","len":0}"""), ByteArray(0)) as BakeDevFrame.Reload
        assertEquals(5L, reload.build)
        assertEquals("/data/local/tmp/5", reload.dir)
        assertEquals(9L, BakeDevProtocol.parse(JSONObject("""{"type":"restart","seq":9}"""), ByteArray(0)).seq)

        for (bad in listOf(
            """{"seq":1}""",
            """{"type":"later","seq":1}""",
            """{"type":"js"}""",
            """{"type":"js","seq":-1}""",
            """{"type":"css","seq":1}""",
            """{"type":"reload","seq":1,"dir":"/x"}""",
        )) {
            try {
                BakeDevProtocol.parse(JSONObject(bad), ByteArray(0))
                fail("parsed $bad")
            } catch (_: IllegalArgumentException) {
            }
        }
        try {
            BakeDevProtocol.parse(JSONObject("""{"type":"css","seq":1,"key":"app.css"}"""), byteArrayOf(0xC3.toByte(), 0x28))
            fail("parsed CSS that is not UTF-8")
        } catch (_: IllegalArgumentException) {
        }
    }

    @Test
    fun aPatchThatAsksForAReloadSaysSo() {
        assertTrue(BakeDevProtocol.jsError(1, "Error: __BAKE_HMR_RELOAD__: src/App.tsx invalidated").getBoolean("needsReload"))
        val thrown = BakeDevProtocol.jsError(2, "TypeError: x is not a function")
        assertFalse(thrown.getBoolean("needsReload"))
        assertEquals("TypeError: x is not a function", thrown.getString("message"))
        assertEquals("error", thrown.getString("type"))
    }

    @Test
    fun anAddressIsAHostAndAPort() {
        assertEquals("10.0.2.2" to 8099, BakeDevProtocol.parseAddress(" tcp://10.0.2.2:8099/ "))
        assertEquals("::1" to 80, BakeDevProtocol.parseAddress("[::1]:80"))
        assertNull(BakeDevProtocol.parseAddress("localhost"))
        assertNull(BakeDevProtocol.parseAddress("localhost:0"))
        assertNull(BakeDevProtocol.parseAddress(":8099"))
    }

    @Test
    fun theClientSaysHelloTakesFramesAndAnswers() {
        val dev = connect(build = 1)
        server.accept().use { conn ->
            val hello = conn.readHeader()
            assertEquals("hello", hello.getString("type"))
            assertEquals(1, hello.getInt("build"))

            conn.send(JSONObject().put("type", "css").put("seq", 1).put("key", "app.css"), ".a{color:red}".toByteArray())
            conn.send(JSONObject().put("type", "later").put("seq", 2))
            conn.send(JSONObject().put("type", "js").put("seq", 3), byteArrayOf(9, 8, 7))
            val css = nextFrame() as BakeDevFrame.Css
            assertEquals(".a{color:red}", css.css)
            // The frame this host does not know is skipped, and the connection goes on.
            val js = nextFrame() as BakeDevFrame.Js
            assertEquals(3L, js.seq)
            assertArrayEquals(byteArrayOf(9, 8, 7), js.bytes)

            dev.send(BakeDevProtocol.applied(1, 0, 1.5))
            dev.send(BakeDevProtocol.shown(1, 20.0, "hydrated"))
            val applied = conn.readHeader()
            assertEquals("applied", applied.getString("type"))
            assertEquals(1, applied.getInt("seq"))
            assertEquals(0, applied.getInt("level"))
            assertEquals(1.5, applied.getDouble("ms"), 0.0)
            assertEquals("hydrated", conn.readHeader().getString("phase"))
        }
    }

    @Test
    fun theClientConnectsAgainWithTheBuildItShowsThen() {
        val dev = connect(build = 1)
        server.accept().use { conn ->
            assertEquals(1, conn.readHeader().getInt("build"))
            dev.build = 2
        }
        server.accept().use { conn ->
            val hello = conn.readHeader()
            assertEquals("hello", hello.getString("type"))
            assertEquals(2, hello.getInt("build"))
        }
    }

    @Test
    fun whatTheHostSaysWithoutAServerWaitsForOne() {
        // Nothing listens on this port yet.
        val port = ServerSocket(0, 1, InetAddress.getLoopbackAddress()).use { it.localPort }
        val dev = BakeDevClient("127.0.0.1", port, 4) { frames.put(it) }.also { client = it }
        dev.send(BakeDevProtocol.shown(4, 12.0, "hydrated"))
        dev.send(BakeDevProtocol.applied(8, 1, 3.0))
        Thread.sleep(300)
        ServerSocket(port, 1, InetAddress.getLoopbackAddress()).use { late ->
            late.soTimeout = 10_000
            late.accept().use { conn ->
                assertEquals("hello", conn.readHeader().getString("type"))
                assertEquals("shown", conn.readHeader().getString("type"))
                val applied = conn.readHeader()
                assertEquals("applied", applied.getString("type"))
                assertEquals(8, applied.getInt("seq"))
            }
        }
    }

    @Test
    fun aClosedClientSendsNothingMore() {
        val dev = connect(build = 1)
        server.accept().use { conn ->
            conn.readHeader()
            dev.close()
            dev.send(BakeDevProtocol.applied(1, 0, 0.0))
            conn.soTimeout = 5000
            try {
                BakeDevProtocol.read(conn.getInputStream())
                fail("a frame after close")
            } catch (_: IOException) {
            }
        }
    }
}
