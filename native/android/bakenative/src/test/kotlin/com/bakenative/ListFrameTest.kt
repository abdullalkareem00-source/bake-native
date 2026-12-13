package com.bakenative

import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/**
 * A `<List>` the core lays out with no height (its rows overflow it, parity5 rn-migration) is
 * still at its frame, 0 tall, as Chromium's box is: [8, 130, 374, 0], not left at its old place.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ListFrameTest {
    @Test
    fun aListWithNoHeightIsAtItsFrame() {
        val list = BakeRecyclerList(RuntimeEnvironment.getApplication())
        list.applyFrame(8, 130, 382, 130)
        assertEquals(listOf(8, 130, 374, 0), listOf(list.left, list.top, list.width, list.height))
        // And again after it had a size.
        list.applyFrame(8, 20, 382, 84)
        list.applyFrame(8, 130, 382, 130)
        assertEquals(listOf(8, 130, 374, 0), listOf(list.left, list.top, list.width, list.height))
    }
}
