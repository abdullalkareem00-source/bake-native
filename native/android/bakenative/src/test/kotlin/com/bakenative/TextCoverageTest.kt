package com.bakenative

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TextCoverageTest {
    @Test
    fun changingTextColorPreservesGlyphCoverageAndAppliesAlphaOnce() {
        val label = BakeText(RuntimeEnvironment.getApplication())
        label.applyFrame(0, 0, 220, 60)
        val image = Bitmap.createBitmap(220, 60, Bitmap.Config.ARGB_8888)
        fun draw(color: Int): IntArray {
            label.applyText("Menu", color, 30f, 400, 1, 0)
            image.eraseColor(Color.TRANSPARENT)
            label.draw(Canvas(image))
            return IntArray(image.width * image.height).also {
                image.getPixels(it, 0, image.width, 0, 0, image.width, image.height)
            }
        }
        val black = draw(Color.BLACK)
        val white = draw(Color.WHITE)
        val blue = draw(0x800000ff.toInt())
        assertTrue(black.any { Color.alpha(it) in 1..254 })
        assertTrue(white.contains(Color.WHITE))
        assertTrue(blue.contains(0x800000ff.toInt()))
        for (i in black.indices) {
            val coverage = Color.alpha(black[i])
            assertEquals(coverage, Color.alpha(white[i]))
            assertEquals(coverage * 128f / 255f, Color.alpha(blue[i]).toFloat(), 1f)
        }
    }
}
