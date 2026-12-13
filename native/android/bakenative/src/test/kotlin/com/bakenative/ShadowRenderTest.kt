package com.bakenative

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * CSS / RN box-shadow (`ShadowSpec`) paints outside the border box on Android, matching Chromium
 * and GPUI instead of silently dropping `shadowColor` / `shadowOffset` / `shadowRadius`.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ShadowRenderTest {
    @Test
    fun boxShadowPaintsBlurredDropShadowOutsideBorderBox() {
        val ctx = RuntimeEnvironment.getApplication()
        val parent = BakeView(ctx)
        parent.applyVisual(
            bgArgb = Color.WHITE,
            rTL = 0f, rTR = 0f, rBR = 0f, rBL = 0f,
            borderWidthPx = 0f, borderArgb = 0,
            opacity = 1f, overflowClip = false, elevationPx = 0f,
        )
        parent.applyFrame(0, 0, 160, 120)

        val card = BakeView(ctx)
        card.applyVisual(
            bgArgb = Color.WHITE,
            rTL = 8f, rTR = 8f, rBR = 8f, rBL = 8f,
            borderWidthPx = 0f, borderArgb = 0,
            opacity = 1f, overflowClip = false, elevationPx = 4f,
        )
        card.applyShadow(
            colorArgb = 0xFF0F172A.toInt(),
            offsetXPx = 0f,
            offsetYPx = 6f,
            radiusPx = 12f,
            opacity = 0.25f,
        )
        card.applyFrame(30, 20, 114, 62)
        parent.addView(card)

        val bmp = Bitmap.createBitmap(160, 120, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(Color.WHITE)
        parent.draw(Canvas(bmp))

        // Below the card (y = 63..74, x = 40..104), the drop shadow darkens the white background.
        var darkened = 0
        for (y in 63..74) {
            for (x in 40..104) {
                val r = Color.red(bmp.getPixel(x, y))
                if (r < 250) darkened++
            }
        }
        assertTrue(
            "expected blurred box-shadow pixels below card bottom (y=63..74), found $darkened darkened px",
            darkened > 50,
        )
    }
}
