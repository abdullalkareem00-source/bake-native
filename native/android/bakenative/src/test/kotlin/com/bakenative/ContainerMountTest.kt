package com.bakenative

import android.app.Activity
import android.graphics.Insets
import android.view.View
import android.view.WindowInsets
import android.widget.FrameLayout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "xhdpi")
class ContainerMountTest {
    private val container = FrameLayout(RuntimeEnvironment.getApplication())

    private fun newRoot(): BakeNativeRootView {
        BakeNativeRootView.skipNativeInitForTest = true
        return try {
            BakeNativeRootView(container.context)
        } finally {
            BakeNativeRootView.skipNativeInitForTest = false
        }
    }

    private fun layout(width: Int, height: Int, top: Int = 0) {
        container.measure(
            View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY),
        )
        container.layout(0, top, width, top + height)
    }

    @Test
    fun keepsHostViewsAndLoadsOnceAtFirstUsableSizeInDp() {
        val sibling = View(container.context)
        container.addView(sibling)
        val root = newRoot()
        val sizes = mutableListOf<Pair<Float, Float>>()
        root.mount(container) { view, width, height ->
            assertSame(root, view)
            assertSame(container, view.parent)
            sizes.add(width to height)
        }
        layout(420, 0)
        assertTrue(sizes.isEmpty())
        layout(420, 260)
        layout(420, 600)
        assertEquals(listOf(210f to 130f), sizes)
        assertEquals(600, root.height)
        assertSame(container, sibling.parent)
        root.destroy()
    }

    @Test
    fun onlySubtractsSystemBarsOverlappingTheContainer() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup()
        val window = activity.get().window.decorView
        activity.get().setContentView(container)
        val root = newRoot()
        val heights = mutableListOf<Float>()
        root.mount(container) { _, _, height -> heights.add(height) }
        val insets = WindowInsets.Builder()
            .setInsets(WindowInsets.Type.systemBars(), Insets.of(0, 48, 0, 96))
            .build()
        window.layout(0, 0, 420, 900)
        root.dispatchApplyWindowInsets(insets)
        layout(420, 96, top = 160)
        assertEquals(listOf(48f), heights)
        root.destroy()
        activity.pause().stop().destroy()
    }

    @Test
    fun measuredContainerBootstrapsContentBeforeThereIsADocumentHeight() {
        val root = newRoot()
        root.fitsContent = true
        val sizes = mutableListOf<Pair<Float, Float>>()
        root.mount(container) { _, width, height -> sizes.add(width to height) }
        layout(420, 96)
        assertEquals(listOf(210f to 48f), sizes)
        root.destroy()
    }

    @Test
    fun destroyCancelsPendingLoad() {
        val root = newRoot()
        root.mount(container) { _, _, _ -> error("Loaded after teardown") }
        root.destroy()
        layout(420, 260)
    }
}
