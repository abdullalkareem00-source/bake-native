package com.bakenative

import android.app.Activity
import android.content.Context
import android.os.Looper
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.RadioButton
import android.widget.Spinner
import android.widget.TextView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class BakeControlAndImeTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    private fun host() = BakeViewHost(
        context = context,
        onDispatchEvent = { _, _, _, _ -> },
        onFireTimer = {},
        onFireRaf = { _, _ -> },
        onResolveFetch = { _, _, _, _, _ -> },
    )

    @Test
    fun keyboardFrameOverridesAnInFlightFieldScroll() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val scroll = BakeScroll(activity)
        val content = BakeView(activity)
        scroll.addView(content)
        activity.setContentView(scroll)
        val main = shadowOf(Looper.getMainLooper())
        main.idle()
        scroll.applyFrame(0, 0, 400, 600)
        content.applyFrame(0, 0, 400, 1400)
        val density = context.resources.displayMetrics.density
        scroll.scrollToDp(0f, 300f / density, animated = true)
        main.idleFor(Duration.ofMillis(300))
        assertEquals(300, scroll.scrollY)
        scroll.scrollToDp(0f, 450f / density, animated = true)
        scroll.scrollToDp(0f, 360f / density, animated = false)
        main.idleFor(Duration.ofMillis(300))
        assertEquals(360, scroll.scrollY)
    }

    @Test
    fun movingBetweenFieldsDoesNotHideTheImeBeforeTheNextRequest() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val zip = EditText(activity)
        val notes = EditText(activity)
        activity.setContentView(FrameLayout(activity).apply {
            isFocusableInTouchMode = true
            addView(zip)
            addView(notes)
        })
        val host = host()
        val ime = shadowOf(context.getSystemService(InputMethodManager::class.java))
        val main = shadowOf(Looper.getMainLooper())
        host.setFocus(zip, true)
        main.idle()
        assertTrue(ime.isSoftInputVisible)
        host.setFocus(zip, false)
        host.setFocus(notes, true)
        assertTrue(ime.isSoftInputVisible)
        main.idle()
        assertTrue(notes.isFocused)
        host.setFocus(notes, false)
        main.idle()
        assertEquals(false, ime.isSoftInputVisible)
    }

    @Test
    fun platformSelectRendersSelectedLabelCompactlyWhenClosed() {
        val host = host()
        val view = host.createView(8) as BakeControlView
        view.applyFrame(0, 0, 180, 36)
        host.setCustomPayload(
            view,
            4,
            """{"options":[{"value":"a","label":"Apple"},{"value":"b","label":"Banana"}],"value":"b"}""",
        )
        val spinner = (0 until view.childCount).map { view.getChildAt(it) }.filterIsInstance<Spinner>().single()
        assertEquals(1, spinner.selectedItemPosition)
        val itemView = spinner.adapter.getView(1, null, spinner) as? TextView
        assertNotNull(itemView)
        assertEquals("Banana", itemView!!.text.toString())
        assertEquals(0, itemView.paddingTop)
        assertEquals(0, itemView.paddingBottom)
        assertTrue(itemView.isSingleLine)
    }

    @Test
    fun platformSelectDeliversPickerChangesWithoutANewCssFrame() {
        val host = host()
        val view = host.createView(8) as BakeControlView
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        activity.setContentView(view)
        view.applyFrame(0, 0, 180, 36)
        host.setCustomPayload(
            view,
            4,
            """{"options":[{"value":"todo","label":"Todo"},{"value":"done","label":"Done"}],"value":"todo"}""",
        )
        val main = shadowOf(Looper.getMainLooper())
        main.idle()
        val spinner = view.getChildAt(0) as Spinner
        val changes = mutableListOf<String>()
        view.setSelectHandler { _, value -> changes.add(value) }

        // The picker calls the single-argument overload. The CSS box stays the same size.
        spinner.setSelection(1)
        assertEquals("Done", (spinner.selectedView as TextView).text.toString())
        main.idle()
        spinner.setSelection(0)
        assertEquals("Todo", (spinner.selectedView as TextView).text.toString())
        main.idle()
        assertEquals(listOf("done", "todo"), changes)
    }

    @Test
    fun checkboxAndRadioFitWithinCompactCssBoxWithoutRightHalfClipping() {
        val host = host()
        val cbView = host.createView(8) as BakeControlView
        cbView.applyFrame(0, 0, 18, 18)
        host.setControl(cbView, BakeControlView.KIND_CHECKBOX, "", true, false, 0.0)
        val cb = (0 until cbView.childCount).map { cbView.getChildAt(it) }.filterIsInstance<CheckBox>().single()
        assertEquals(0, cb.minimumWidth)
        assertEquals(0, cb.minimumHeight)
        assertTrue("scaled width must fit inside 18px box", cb.width * cb.scaleX <= 18.01f)
        assertTrue("scaled height must fit inside 18px box", cb.height * cb.scaleY <= 18.01f)

        val rbView = host.createView(8) as BakeControlView
        rbView.applyFrame(0, 0, 18, 18)
        host.setControl(rbView, BakeControlView.KIND_RADIO, "", true, false, 0.0)
        val rb = (0 until rbView.childCount).map { rbView.getChildAt(it) }.filterIsInstance<RadioButton>().single()
        assertEquals(0, rb.minimumWidth)
        assertEquals(0, rb.minimumHeight)
        assertTrue("scaled width must fit inside 18px box", rb.width * rb.scaleX <= 18.01f)
        assertTrue("scaled height must fit inside 18px box", rb.height * rb.scaleY <= 18.01f)
    }

    @Test
    fun syncModuleMethodAnswersNullWithUnitInsteadOfFallingThroughToAsync() {
        val host = host()
        var asyncCalls = 0
        host.registerModule("Linking") { method, _ ->
            when (method) {
                "getInitialURLSync" -> Unit
                "version" -> "1"
                else -> null
            }
        }
        host.registerAsyncModule("Linking") { _, _, resolve, _ ->
            asyncCalls++
            resolve(null)
        }
        // A sync method whose value is null answers null at once, never a pending promise.
        assertEquals(null, host.invokeModule("Linking", "getInitialURLSync"))
        assertEquals(0, asyncCalls)
        assertEquals("1", host.invokeModule("Linking", "version"))
        // Calibration: null from the sync handler hands an async method to the async handler.
        host.invokeModule("Linking", "getInitialURL")
        assertEquals(1, asyncCalls)
    }

    @Test
    fun imeInsetsDuringAnAnimationLeaveTheSettledEventToTheAnimation() {
        val gate = ImeInsetsGate()
        // No animation (an IME without one, or API < 30 paths): the insets change is the event.
        assertTrue(gate.reportsChange(0, 840))
        assertEquals(false, gate.reportsChange(840, 840))
        // adjustResize hands over the end-state insets after onPrepare, before onStart: one show,
        // reported by the animation's onEnd, never also by the insets (the duplicate start/end pair).
        gate.prepare()
        assertEquals(false, gate.reportsChange(0, 840))
        gate.end()
        assertTrue(gate.reportsChange(840, 0))
        gate.prepare()
        assertEquals(false, gate.reportsChange(840, 0))
        gate.end()
    }

    @Test
    fun imeAvoidancePansBottomFocusedEditTextAboveKeyboardAndResetsOnDismiss() {
        // Non-scrollable edge-to-edge screen (800px tall, 300px IME, bottom composer at y=770px)
        val (scroll0, pan0) = computeImeKeyboardAvoidance(
            rootHeightPx = 800,
            effBottomInsetPx = 0,
            imeOverlapPx = 300,
            focusedBottomUntranslatedPx = 770f,
            availScrollPx = 0,
            marginPx = 12f,
        )
        assertEquals(0, scroll0)
        assertEquals(-282f, pan0, 0.01f)

        // Scrollable screen with partial headroom (100px scroll + remaining pan)
        val (scroll1, pan1) = computeImeKeyboardAvoidance(
            rootHeightPx = 800,
            effBottomInsetPx = 0,
            imeOverlapPx = 300,
            focusedBottomUntranslatedPx = 770f,
            availScrollPx = 100,
            marginPx = 12f,
        )
        assertEquals(100, scroll1)
        assertEquals(-182f, pan1, 0.01f)

        // Field already visible above keyboard -> no scroll or pan
        val (scroll2, pan2) = computeImeKeyboardAvoidance(
            rootHeightPx = 800,
            effBottomInsetPx = 0,
            imeOverlapPx = 300,
            focusedBottomUntranslatedPx = 300f,
            availScrollPx = 0,
            marginPx = 12f,
        )
        assertEquals(0, scroll2)
        assertEquals(0f, pan2, 0.01f)

        // Keyboard dismissed -> reset to 0
        val (scroll3, pan3) = computeImeKeyboardAvoidance(
            rootHeightPx = 800,
            effBottomInsetPx = 0,
            imeOverlapPx = 0,
            focusedBottomUntranslatedPx = 770f,
            availScrollPx = 0,
            marginPx = 12f,
        )
        assertEquals(0, scroll3)
        assertEquals(0f, pan3, 0.01f)
    }

    @Test
    fun keyboardModuleRoutesDismissHeightVisibleAndAvoidanceMode() {
        val host = host()
        val calls = mutableListOf<Pair<String, List<Any?>>>()
        host.onKeyboardCommand = { method, args ->
            calls.add(method to args)
            when (method) {
                "isVisible" -> true
                "getHeight" -> 312.5
                "dismiss", "setAvoidanceMode" -> true
                else -> null
            }
        }
        assertEquals(true, host.invokeModule("Keyboard", "setAvoidanceMode", listOf("manual")))
        assertEquals(true, host.invokeModule("Keyboard", "isVisible"))
        assertEquals(312.5, host.invokeModule("Keyboard", "getHeight"))
        assertEquals(true, host.invokeModule("Keyboard", "dismiss"))
        assertEquals(
            listOf(
                "setAvoidanceMode" to listOf<Any?>("manual"),
                "isVisible" to emptyList<Any?>(),
                "getHeight" to emptyList<Any?>(),
                "dismiss" to emptyList<Any?>(),
            ),
            calls,
        )
    }
}
