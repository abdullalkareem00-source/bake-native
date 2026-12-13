package com.bakenative

import android.content.Context
import android.widget.Spinner
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/**
 * A `<select>` whose box is the author's (`appearance: none`, as shadcn's NativeSelect): the core
 * sends its payload with BAKE_CUSTOM_TYPE_AUTHOR_CONTROL (7) and its selected option's label as
 * text. The host draws that label over the author's box and keeps the spinner, invisible, for the
 * picker on tap. A select the platform draws (BAKE_CUSTOM_TYPE_CONTROL, 4) shows the spinner.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class AuthorSelectTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    private val payload = """{"options":[{"value":"a","label":"Apple"},{"value":"b","label":"Banana"}],"value":"b"}"""

    private fun host() = BakeViewHost(
        context = context,
        onDispatchEvent = { _, _, _, _ -> },
        onFireTimer = {},
        onFireRaf = { _, _ -> },
        onResolveFetch = { _, _, _, _, _ -> },
    )

    @Test
    fun anAuthorSelectDrawsItsLabelAsText() {
        val host = host()
        val view = host.createView(8) as BakeControlView
        view.applyFrame(0, 0, 160, 32)
        host.setCustomPayload(view, 7, payload)
        val label = view.authorLabel
        assertNotNull("an author select has a text label", label)
        host.setText(view, "Banana", 0xFF000000.toInt(), 14f, 400, 1, 0, insetTopDp = 6f, insetLeftDp = 11f)
        assertEquals("Banana", label!!.textValue)
        val spinner = (0 until view.childCount).map { view.getChildAt(it) }.filterIsInstance<Spinner>().single()
        assertEquals("the spinner stays for the picker, unseen", 0f, spinner.alpha)

        // The select becomes the platform's: the spinner shows and the label goes.
        host.setCustomPayload(view, 4, payload)
        assertNull(view.authorLabel)
        assertEquals(1f, spinner.alpha)
        assertEquals(1, view.childCount)
    }

    @Test
    fun aPlatformSelectHasNoLabel() {
        val host = host()
        val view = host.createView(8) as BakeControlView
        host.setCustomPayload(view, 4, payload)
        assertNull(view.authorLabel)
        // Text for a platform select is not drawn.
        host.setText(view, "Banana", 0xFF000000.toInt(), 14f, 400, 1, 0)
        assertNull(view.authorLabel)
    }
}
