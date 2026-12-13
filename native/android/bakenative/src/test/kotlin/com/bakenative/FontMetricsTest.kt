package com.bakenative

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.math.ceil

/**
 * The font metrics the Android host gives the core (`bake_host.font_metrics`, through
 * `BakeViewHost.fontMetrics`) against Chromium: Bake Parity Sans
 * (tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf) at 1x, a span's content area split at its
 * baseline and its block's `line-height: normal`, as Chromium 1255 reports them.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class FontMetricsTest {
    private val font: File = generateSequence(File("").absoluteFile) { it.parentFile }
        .map { File(it, "tests/e2e/parity5/fonts/BakeParitySans-Regular.ttf") }
        .first { it.isFile }

    // Chromium: font size to (ascent, descent, line-height: normal).
    private val chromium = linkedMapOf(
        12f to floatArrayOf(14f, 3f, 17f),
        14f to floatArrayOf(16f, 4f, 20f),
        15f to floatArrayOf(17f, 4f, 21f),
        16f to floatArrayOf(19f, 5f, 24f),
        20f to floatArrayOf(23f, 6f, 29f),
    )

    private fun host() = BakeViewHost(
        context = RuntimeEnvironment.getApplication(),
        onDispatchEvent = { _, _, _, _ -> },
        onFireTimer = {},
        onFireRaf = { _, _ -> },
        onResolveFetch = { _, _, _, _, _ -> },
    )

    @Before
    fun parityFont() {
        BakeTypefaceCache.registerFont("Bake Parity Sans", font)
        BakeTypefaceCache.setDefaultFamily("Bake Parity Sans")
    }

    @After
    fun systemFont() {
        BakeTypefaceCache.setDefaultFamily(null)
    }

    @Test
    fun repeatedLabelsFollowWidthLineLimitAndFontChangesOnTheSameHost() {
        val reused = host()
        val label = "Limited edition cotton jacket"
        fun compare(text: String, width: Float, lines: Int, size: Float = 15f, weight: Int = 400): Long {
            val expected = host().measureText(text, size, weight, lines, width)
            val actual = reused.measureText(text, size, weight, lines, width)
            assertEquals(expected, actual)
            return actual
        }
        val wide = compare(label, 400f, 0)
        val wrapped = compare(label, 64f, 0)
        assertNotEquals(wide, wrapped)
        assertNotEquals(wrapped, compare(label, 64f, 1))
        assertNotEquals(wide, compare(label, 400f, 0, size = 20f))
        assertNotEquals(wide, compare("Sale", 400f, 0))
        assertEquals(wide, compare(label, 400f, 0))
        BakeTypefaceCache.setDefaultFamily(null)
        assertNotEquals(wide, compare(label, 400f, 0))
        compare(label, 400f, 0, weight = 700)
        BakeTypefaceCache.setDefaultFamily("Bake Parity Sans")
        assertEquals(wrapped, compare(label, 64f, 0))
    }

    @Test
    fun hostReportsChromiumsMetricsForItsMeasureFont() {
        val host = host()
        for ((size, want) in chromium) {
            val m = host.fontMetrics(size, 400)
            assertArrayEquals("${size}px", want, m, 0f)
            // measureText's line is the same line-height: normal.
            val h = java.lang.Float.intBitsToFloat((host.measureText("Ag", size, 400, 0, -1f) and 0xFFFFFFFFL).toInt())
            assertEquals("${size}px measureText line", m[2], h, 0f)
        }
    }

    /** Calibration: ceiling each metric (WebKit's iOS rule) is not Chromium's: 12px's descent is 3. */
    @Test
    fun ceiledMetricsAreRejected() {
        val paint = android.graphics.Paint().apply {
            textSize = 12f
            typeface = BakeTypefaceCache.get(400)
        }
        assertNotEquals(3f, ceil(paint.fontMetrics.descent))
        assertEquals(3f, host().fontMetrics(12f, 400)[1])
    }

    /**
     * At 2x (xhdpi) Chromium rounds each metric to a device pixel: half CSS px, so a 15px span's
     * content area is 22 (17.5 + 4.5), as the Android WebView reports it (parity5 react-view-defaults
     * on a Samsung A18), not the 21 that rounding in CSS px gives.
     */
    @Test
    @Config(qualifiers = "xhdpi")
    fun metricsAreRoundedToDevicePixels() {
        val host = host()
        val chromium2x = linkedMapOf(
            12f to floatArrayOf(14f, 3.5f, 17.5f),
            14f to floatArrayOf(16f, 4f, 20f),
            15f to floatArrayOf(17.5f, 4.5f, 22f),
            16f to floatArrayOf(18.5f, 4.5f, 23f),
            20f to floatArrayOf(23f, 6f, 29f),
        )
        for ((size, want) in chromium2x) {
            val m = host.fontMetrics(size, 400)
            assertArrayEquals("${size}px at 2x", want, m, 0f)
            val h = java.lang.Float.intBitsToFloat((host.measureText("Ag", size, 400, 0, -1f) and 0xFFFFFFFFL).toInt())
            assertEquals("${size}px measureText line at 2x", m[2], h, 0f)
        }
    }

    /**
     * A single line's baseline as Chromium places it (device px): 14px Bake Parity Sans at 2x in a
     * 20px line (40 device px) has a content area of 32 + 8 = 40, so the baseline is 32 below the
     * line's top; 15px (35 + 9 = 44) in the same line floors its leading of -2 and sits at 33.
     * Calibration: the unrounded ascent (32.48) is not it.
     */
    @Test
    fun aLinesBaselineIsChromiums() {
        assertEquals(32f, chromiumBaseline(0f, 40f, 32f, 40f), 0f)
        assertEquals(33f, chromiumBaseline(0f, 40f, 35f, 44f), 0f)
        assertEquals(43f, chromiumBaseline(10f, 40f, 35f, 44f), 0f)
        assertNotEquals(32f, chromiumBaseline(0f, 40f, 32.48f, 40.55f))
    }

    @Test
    @Config(sdk = [34, 35])
    fun spacingStartsAfterTheFirstGlyphAndTracksChangesToFontSize() {
        val view = BakeText(RuntimeEnvironment.getApplication())
        view.layout(0, 0, 180, 80)
        fun ink(size: Float, spacing: Float): IntRange {
            view.applyText("Hxxx", Color.BLACK, size, 400, 1, 0, letterSpacingPx = spacing)
            val bitmap = Bitmap.createBitmap(180, 80, Bitmap.Config.ARGB_8888)
            view.draw(Canvas(bitmap))
            val columns = (0 until bitmap.width).filter { x ->
                (0 until bitmap.height).any { y -> Color.alpha(bitmap.getPixel(x, y)) >= 128 }
            }
            return columns.first()..columns.last()
        }
        // Chromium, 40px Bake Parity Sans. Changing the three gaps moves only the trailing edge.
        assertEquals(4..87, ink(40f, 0f))
        assertEquals(4..75, ink(40f, -4f))
        assertEquals(4..99, ink(40f, 4f))
        ink(20f, -4f)
        assertEquals(4..75, ink(40f, -4f))
    }

    @Test
    @Config(sdk = [34, 35])
    fun centeredLinesKeepTheirFractionalAdvance() {
        val view = BakeText(RuntimeEnvironment.getApplication())
        view.layout(0, 0, 341, 140)
        view.applyText("BakeNative\nOctane", Color.BLACK, 40f, 400, 0, 1, lineHeightPx = 70f)
        val bitmap = Bitmap.createBitmap(341, 140, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bitmap))
        fun inkCenter(top: Int): Float {
            var ink = 0L
            var moment = 0L
            for (y in top until top + 70) for (x in 0 until bitmap.width) {
                val a = Color.alpha(bitmap.getPixel(x, y))
                ink += a
                moment += a * x
            }
            return moment.toFloat() / ink
        }
        // Chromium, same font and width. Line origins are 64.65625px and 104.1875px.
        assertEquals(165.23f, inkCenter(0), 0.4f)
        assertEquals(168.99f, inkCenter(70), 0.4f)
    }
}
