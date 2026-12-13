package com.bakenative

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.view.View
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class OpacityOverflowTest {
    @Test
    fun translucentGroupBlendsOnceAcrossItsVisibleOverflow() {
        val context = RuntimeEnvironment.getApplication()
        val root = BakeView(context)
        val group = BakeView(context)
        val child = View(context).apply { setBackgroundColor(Color.BLUE) }
        root.addView(group)
        group.addView(child)
        root.applyFrame(0, 0, 80, 80)
        group.applyFrame(10, 10, 50, 40)
        child.layout(0, 20, 40, 50)
        val pixels = Bitmap.createBitmap(80, 80, Bitmap.Config.ARGB_8888)
        for (clip in listOf(false, true, false)) {
            group.applyVisual(Color.RED, 0f, 0f, 0f, 0f, 0f, 0, 0.5f, clip, 0f, 0, 0)
            pixels.eraseColor(Color.WHITE)
            root.draw(Canvas(pixels))
            val overlap = pixels.getPixel(20, 35)
            assertEquals(Color.red(overlap), Color.green(overlap))
            assertEquals(128f, Color.green(overlap).toFloat(), 1f)
            assertEquals(255, Color.blue(overlap))
            assertEquals(if (clip) Color.WHITE else overlap, pixels.getPixel(20, 45))
        }
    }
}
